import type {
	IDataObject,
	IExecuteFunctions,
	ILoadOptionsFunctions,
	INode,
	INodeExecutionData,
	INodeListSearchResult,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, sleep } from 'n8n-workflow';

import { companyFields, companyOperations } from './descriptions/CompanyDescription';
import { jobFields, jobOperations } from './descriptions/JobDescription';
import {
	addressFields,
	addressOperations,
	imageFields,
	imageOperations,
	researchFields,
	researchOperations,
	vehicleFields,
	vehicleOperations,
} from './descriptions/LookupDescriptions';
import { personFields, personOperations } from './descriptions/PersonDescription';
import {
	deepSearchApiRequest,
	LOOKUP_TIMEOUT_MS,
	LOOKUPS,
	OPERATION_PATHS,
	simplifyJob,
	simplifyLookup,
	TERMINAL_JOB_STATUSES,
	type OperationId,
} from './GenericFunctions';

const POLL_INTERVAL_MS = 5000;
const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/;
const JOB_PAGE_LIMIT = 100;

const OPERATION_LABELS: Record<OperationId, string> = {
	search: 'Person search',
	dossier: 'Person report',
	chat: 'Person question',
	entity_search: 'Company search',
	entity_dossier: 'Company report',
	reverse_image: 'Image search',
	vin: 'Vehicle report',
	research: 'Research',
	address: 'Address report',
};

/** Drops fields the user added but left empty, so the API sees only real values. */
function compact(fields: IDataObject): IDataObject {
	return Object.fromEntries(
		Object.entries(fields).filter(
			([, value]) => value !== '' && value !== undefined && value !== null,
		),
	);
}

function listFrom(value: unknown): string[] {
	return String(value ?? '')
		.split(',')
		.map((entry) => entry.trim())
		.filter(Boolean);
}

/** The request body each lookup sends, without the transport fields. */
function lookupInput(
	this: IExecuteFunctions,
	resource: string,
	operation: string,
	i: number,
): IDataObject {
	const param = (name: string) => this.getNodeParameter(name, i) as string;
	const extra = () => compact(this.getNodeParameter('additionalFields', i, {}) as IDataObject);

	switch (`${resource}:${operation}`) {
		case 'person:search': {
			const type = param('searchType');
			const input: IDataObject = { query: param('query').trim(), type };
			if (type === 'username') {
				const platforms = this.getNodeParameter('platforms', i, []) as string[];
				if (platforms.length > 8) {
					throw new NodeOperationError(this.getNode(), 'Choose up to 8 platforms', {
						itemIndex: i,
						description: 'Leave Platforms empty to check every supported platform.',
					});
				}
				if (platforms.length) input.platforms = platforms;
			}
			return input;
		}
		case 'person:getReport': {
			const { refresh, linkedProfileUrls, ...details } = extra();
			const person: IDataObject = { ...details, name: param('name').trim() };
			const urls = listFrom(linkedProfileUrls);
			if (urls.length) person.linkedProfileUrls = urls;
			return compact({ person, refresh: refresh === true ? true : undefined });
		}
		case 'person:ask': {
			const { context } = extra();
			return compact({
				person: { name: param('name').trim() },
				messages: [{ role: 'user', content: param('question').trim() }],
				context,
			});
		}
		case 'company:search':
			return { query: param('query').trim() };
		case 'company:getReport': {
			const { refresh, ...details } = extra();
			return compact({
				company: { ...details, name: param('name').trim() },
				refresh: refresh === true ? true : undefined,
			});
		}
		case 'vehicle:getReport': {
			const { refresh } = extra();
			const vin = param('vin')
				.replace(/[\s-]+/g, '')
				.toUpperCase();
			if (!VIN_PATTERN.test(vin)) {
				throw new NodeOperationError(this.getNode(), `"${vin}" is not a valid VIN`, {
					itemIndex: i,
					description: 'Enter the 17-character VIN without the letters I, O or Q.',
				});
			}
			return compact({ vin, refresh: refresh === true ? true : undefined });
		}
		case 'address:getReport':
			return { address: param('address').trim() };
		case 'image:reverseSearch':
			return { imageUrl: param('imageUrl').trim() };
		case 'research:run':
			return { query: param('query').trim(), subjectType: param('subjectType'), depth: 'deep' };
	}
	throw new NodeOperationError(this.getNode(), `The operation "${operation}" is not supported`, {
		itemIndex: i,
	});
}

async function runLookup(this: IExecuteFunctions, resource: string, operation: string, i: number) {
	const operationId = LOOKUPS[resource]?.[operation];
	if (!operationId) {
		throw new NodeOperationError(this.getNode(), `The operation "${operation}" is not supported`, {
			itemIndex: i,
		});
	}

	const input = lookupInput.call(this, resource, operation, i);
	const simplify = this.getNodeParameter('simplify', i, true) as boolean;
	const options = this.getNodeParameter('options', i, {}) as IDataObject;
	const idempotencyKey = (options.idempotencyKey as string | undefined)?.trim() || undefined;
	const sandbox = options.sandbox === true;

	if (options.runInBackground === true) {
		const { job } = (await deepSearchApiRequest.call(this, 'POST', '/jobs', {
			body: compact({ operation: operationId, input, sandbox: sandbox || undefined }),
			idempotencyKey,
			itemIndex: i,
		})) as { job: IDataObject };
		return [simplify ? simplifyJob(job) : job];
	}

	const response = await deepSearchApiRequest.call(this, 'POST', OPERATION_PATHS[operationId], {
		body: compact({ ...input, format: 'json', sandbox: sandbox || undefined }),
		idempotencyKey,
		timeout: LOOKUP_TIMEOUT_MS,
		itemIndex: i,
	});
	return simplify ? simplifyLookup(operationId, response) : [response];
}

async function runJob(
	this: IExecuteFunctions,
	operation: string,
	i: number,
): Promise<IDataObject[]> {
	const simplify = this.getNodeParameter('simplify', i, true) as boolean;
	const shape = (job: IDataObject) => (simplify ? simplifyJob(job) : job);

	if (operation === 'getAll') {
		const returnAll = this.getNodeParameter('returnAll', i) as boolean;
		const limit = returnAll ? Infinity : (this.getNodeParameter('limit', i) as number);
		const jobs: IDataObject[] = [];
		let cursor: string | undefined;
		do {
			const qs: IDataObject = { limit: Math.min(JOB_PAGE_LIMIT, limit - jobs.length) };
			if (cursor) qs.cursor = cursor;
			const page = (await deepSearchApiRequest.call(this, 'GET', '/jobs', {
				qs,
				itemIndex: i,
			})) as {
				jobs?: IDataObject[];
				next_cursor?: string | null;
			};
			jobs.push(...(page.jobs ?? []));
			cursor = page.next_cursor ?? undefined;
		} while (cursor && jobs.length < limit);
		return jobs.slice(0, limit).map(shape);
	}

	const jobId = String(this.getNodeParameter('jobId', i, '', { extractValue: true })).trim();
	if (!jobId) {
		throw new NodeOperationError(this.getNode(), 'Choose a job or enter its ID', { itemIndex: i });
	}
	const path = `/jobs/${encodeURIComponent(jobId)}`;

	if (operation === 'cancel') {
		const { job } = (await deepSearchApiRequest.call(this, 'POST', `${path}/cancel`, {
			body: {},
			itemIndex: i,
		})) as { job: IDataObject };
		return [shape(job)];
	}

	if (operation === 'get') {
		const wait = this.getNodeParameter('waitForCompletion', i, false) as boolean;
		const deadline = wait
			? Date.now() + (this.getNodeParameter('maxWaitMinutes', i, 10) as number) * 60_000
			: 0;
		let { job } = (await deepSearchApiRequest.call(this, 'GET', path, { itemIndex: i })) as {
			job: IDataObject;
		};
		while (
			wait &&
			!TERMINAL_JOB_STATUSES.has(String(job.status)) &&
			Date.now() + POLL_INTERVAL_MS < deadline
		) {
			await sleep(POLL_INTERVAL_MS);
			({ job } = (await deepSearchApiRequest.call(this, 'GET', path, { itemIndex: i })) as {
				job: IDataObject;
			});
		}
		return [shape(job)];
	}

	throw new NodeOperationError(this.getNode(), `The operation "${operation}" is not supported`, {
		itemIndex: i,
	});
}

/**
 * Errors from this node's own code are already NodeApiError or
 * NodeOperationError with the item index set; anything else is wrapped.
 */
function throwAsNodeError(node: INode, error: unknown, itemIndex: number): never {
	if (error instanceof NodeApiError || error instanceof NodeOperationError) throw error;
	throw new NodeOperationError(node, error as Error, { itemIndex });
}

export class DeepSearch implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'DeepSearch',
		name: 'deepSearch',
		icon: {
			light: 'file:../../icons/deepsearch.svg',
			dark: 'file:../../icons/deepsearch.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description:
			'Look up people, companies, vehicles and addresses, reverse-search images and run sourced web research with DeepSearch',
		defaults: { name: 'DeepSearch' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'deepSearchApi', required: true }],
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Address', value: 'address' },
					{ name: 'Company', value: 'company' },
					{ name: 'Image', value: 'image' },
					{ name: 'Job', value: 'job' },
					{ name: 'Person', value: 'person' },
					{ name: 'Research', value: 'research' },
					{ name: 'Vehicle', value: 'vehicle' },
				],
				default: 'person',
			},
			...personOperations,
			...personFields,
			...companyOperations,
			...companyFields,
			...vehicleOperations,
			...vehicleFields,
			...addressOperations,
			...addressFields,
			...imageOperations,
			...imageFields,
			...researchOperations,
			...researchFields,
			...jobOperations,
			...jobFields,
		],
	};

	methods = {
		listSearch: {
			async searchJobs(
				this: ILoadOptionsFunctions,
				filter?: string,
				paginationToken?: string,
			): Promise<INodeListSearchResult> {
				const qs: IDataObject = { limit: JOB_PAGE_LIMIT };
				if (paginationToken) qs.cursor = paginationToken;
				const page = (await deepSearchApiRequest.call(this, 'GET', '/jobs', { qs })) as {
					jobs?: IDataObject[];
					next_cursor?: string | null;
				};
				const needle = filter?.trim().toLowerCase();
				const results = (page.jobs ?? [])
					.map((job) => {
						const label = OPERATION_LABELS[job.operation as OperationId] ?? String(job.operation);
						const created = String(job.created_at ?? '')
							.slice(0, 16)
							.replace('T', ' ');
						return { name: `${label} · ${job.status} · ${created}`, value: String(job.id) };
					})
					.filter(
						(job) =>
							!needle || job.name.toLowerCase().includes(needle) || job.value.includes(needle),
					);
				return { results, paginationToken: page.next_cursor ?? undefined };
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;
				const results =
					resource === 'job'
						? await runJob.call(this, operation, i)
						: await runLookup.call(this, resource, operation, i);
				returnData.push(...results.map((json) => ({ json, pairedItem: { item: i } })));
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({ json: { error: (error as Error).message }, pairedItem: { item: i } });
					continue;
				}
				throwAsNodeError(this.getNode(), error, i);
			}
		}

		return [returnData];
	}
}

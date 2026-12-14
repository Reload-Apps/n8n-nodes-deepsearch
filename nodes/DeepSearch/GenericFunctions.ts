import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	IN8nHttpFullResponse,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';
import { version } from '../../package.json';

export const API_BASE_URL = 'https://deepsearch.app/api/v1';

/** Lets DeepSearch count requests from this node; it never affects auth or billing. */
const CLIENT_HEADER = `deepsearch-n8n/${version}`;

/** Research may run for up to 800 seconds; other lookups for up to 300. */
export const LOOKUP_TIMEOUT_MS = 15 * 60 * 1000;
const DEFAULT_TIMEOUT_MS = 60 * 1000;

export type OperationId =
	| 'search'
	| 'dossier'
	| 'chat'
	| 'entity_search'
	| 'entity_dossier'
	| 'reverse_image'
	| 'vin'
	| 'research'
	| 'address';

export const OPERATION_PATHS: Record<OperationId, string> = {
	search: '/search',
	dossier: '/dossier',
	chat: '/chat',
	entity_search: '/entity/search',
	entity_dossier: '/entity/dossier',
	reverse_image: '/reverse-image',
	vin: '/vin',
	research: '/research',
	address: '/address',
};

/** Which API operation each resource and node operation runs. */
export const LOOKUPS: Record<string, Record<string, OperationId>> = {
	person: { search: 'search', getReport: 'dossier', ask: 'chat' },
	company: { search: 'entity_search', getReport: 'entity_dossier' },
	vehicle: { getReport: 'vin' },
	address: { getReport: 'address' },
	image: { reverseSearch: 'reverse_image' },
	research: { run: 'research' },
};

interface RequestOptions {
	body?: IDataObject;
	qs?: IDataObject;
	idempotencyKey?: string;
	timeout?: number;
	itemIndex?: number;
}

interface ApiErrorBody {
	error?: { code?: string; message?: string; url?: string; docs_url?: string };
}

export async function deepSearchApiRequest(
	this: IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	path: string,
	options: RequestOptions = {},
): Promise<IDataObject> {
	const headers: IDataObject = { 'X-DeepSearch-Client': CLIENT_HEADER, Accept: 'application/json' };
	if (options.idempotencyKey) headers['Idempotency-Key'] = options.idempotencyKey;

	const request: IHttpRequestOptions = {
		method,
		url: `${API_BASE_URL}${path}`,
		headers,
		json: true,
		timeout: options.timeout ?? DEFAULT_TIMEOUT_MS,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
	};
	if (options.qs) request.qs = options.qs;
	if (options.body) request.body = options.body;

	const response = (await this.helpers.httpRequestWithAuthentication.call(
		this,
		'deepSearchApi',
		request,
	)) as IN8nHttpFullResponse;

	if (response.statusCode >= 400) {
		const body = (response.body ?? {}) as ApiErrorBody;
		const apiError = body.error ?? {};
		const link = apiError.url ?? apiError.docs_url;
		throw new NodeApiError(this.getNode(), (body as JsonObject) ?? {}, {
			httpCode: String(response.statusCode),
			message: apiError.message ?? `DeepSearch answered with HTTP ${response.statusCode}`,
			description:
				[apiError.code && `Code: ${apiError.code}`, link].filter(Boolean).join(' · ') || undefined,
			itemIndex: options.itemIndex,
		});
	}

	return (response.body ?? {}) as IDataObject;
}

function omit(object: IDataObject, keys: string[]): IDataObject {
	return Object.fromEntries(Object.entries(object).filter(([key]) => !keys.includes(key)));
}

/** Strips the progress events and envelope a workflow rarely needs. */
function withoutEnvelope(body: IDataObject): IDataObject {
	return omit(body, ['events', 'metadata']);
}

/**
 * The result an n8n user wants from each operation. Searches return one item
 * per match; reports return the report itself with its request ID.
 */
export function simplifyLookup(operation: OperationId, body: IDataObject): IDataObject[] {
	const requestId = body.request_id;
	const pick = (key: string) => ({ ...((body[key] as IDataObject) ?? {}), request_id: requestId });

	switch (operation) {
		case 'search':
			return ((body.hits as IDataObject[]) ?? []).map((hit) => ({ ...hit }));
		case 'entity_search':
			return ((body.companies as IDataObject[]) ?? []).map((company) => ({ ...company }));
		case 'dossier':
			return [pick('dossier')];
		case 'entity_dossier':
			return [pick('company')];
		case 'vin':
			return [pick('vehicle')];
		case 'address':
			return [pick('address')];
		case 'reverse_image':
			return [pick('result')];
		case 'chat':
			return [
				{
					answer: body.answer,
					related_questions: body.related_questions,
					request_id: requestId,
				},
			];
		case 'research':
			return [
				{
					query: body.query,
					subject_type: body.subject_type,
					report: body.report,
					sources: body.sources,
					related_questions: body.related_questions,
					request_id: requestId,
				},
			];
	}
}

/** A job with its result reduced to the payload, without the progress events. */
export function simplifyJob(job: IDataObject): IDataObject {
	const rest = omit(job, ['links']);
	const result = job.result as IDataObject | null | undefined;
	return result ? { ...rest, result: withoutEnvelope(result) } : rest;
}

export const TERMINAL_JOB_STATUSES = new Set(['succeeded', 'failed', 'cancelled']);

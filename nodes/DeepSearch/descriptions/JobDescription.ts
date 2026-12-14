import type { INodeProperties } from 'n8n-workflow';

const JOB_ID_PATTERN =
	'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$';

export const jobOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['job'] } },
		options: [
			{
				name: 'Cancel',
				value: 'cancel',
				description: 'Stop a queued or running background job',
				action: 'Cancel a job',
			},
			{
				name: 'Get',
				value: 'get',
				description: 'Get the status of a background job, and its result once it has finished',
				action: 'Get a job',
			},
			{
				name: 'Get Many',
				value: 'getAll',
				description: 'List your background jobs, newest first',
				action: 'Get many jobs',
			},
		],
		default: 'get',
	},
];

export const jobFields: INodeProperties[] = [
	{
		displayName: 'Job',
		name: 'jobId',
		type: 'resourceLocator',
		required: true,
		default: { mode: 'list', value: '' },
		displayOptions: { show: { resource: ['job'], operation: ['get', 'cancel'] } },
		description: 'The background job. Map the ID from a step that ran with Run in Background.',
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'searchJobs', searchable: true },
			},
			{
				displayName: 'ID',
				name: 'id',
				type: 'string',
				placeholder: 'e.g. 3f2b8c1e-5d4a-4c9b-8e7f-1a2b3c4d5e6f',
				validation: [
					{
						type: 'regex',
						properties: {
							regex: JOB_ID_PATTERN,
							errorMessage: 'Enter a job ID returned by DeepSearch',
						},
					},
				],
			},
		],
	},
	{
		displayName: 'Wait for Completion',
		name: 'waitForCompletion',
		type: 'boolean',
		default: false,
		displayOptions: { show: { resource: ['job'], operation: ['get'] } },
		description:
			'Whether to keep checking the job until it finishes. If it is still running when Max Wait runs out, the node returns it with its current status.',
	},
	{
		displayName: 'Max Wait (Minutes)',
		name: 'maxWaitMinutes',
		type: 'number',
		typeOptions: { minValue: 1, maxValue: 30 },
		default: 10,
		displayOptions: { show: { resource: ['job'], operation: ['get'], waitForCompletion: [true] } },
		description: 'How long to keep checking before returning the job as it is',
	},
	{
		displayName: 'Return All',
		name: 'returnAll',
		type: 'boolean',
		default: false,
		displayOptions: { show: { resource: ['job'], operation: ['getAll'] } },
		description: 'Whether to return all results or only up to a given limit',
	},
	{
		displayName: 'Limit',
		name: 'limit',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 50,
		displayOptions: { show: { resource: ['job'], operation: ['getAll'], returnAll: [false] } },
		description: 'Max number of results to return',
	},
	{
		displayName: 'Simplify',
		name: 'simplify',
		type: 'boolean',
		default: true,
		displayOptions: { show: { resource: ['job'] } },
		description:
			"Whether to leave out each result's usage, metadata and progress events and return the result itself",
	},
];

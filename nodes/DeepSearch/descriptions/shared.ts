import type { INodeProperties } from 'n8n-workflow';

/**
 * Fields every lookup operation shares: whether to simplify the response, and
 * how to run it (wait for the result, or start a background job).
 */
export function runFields(resource: string, operations: string[]): INodeProperties[] {
	const show = { resource: [resource], operation: operations };
	return [
		{
			displayName: 'Simplify',
			name: 'simplify',
			type: 'boolean',
			default: true,
			displayOptions: { show },
			description:
				'Whether to return only the result itself instead of the full API response with usage, metadata and progress events',
		},
		{
			displayName: 'Options',
			name: 'options',
			type: 'collection',
			placeholder: 'Add option',
			default: {},
			displayOptions: { show },
			options: [
				{
					displayName: 'Idempotency Key',
					name: 'idempotencyKey',
					type: 'string',
					default: '',
					description:
						'A unique key for this request, such as the ID of the record that triggered it. Retrying with the same key returns the original result instead of charging again.',
				},
				{
					displayName: 'Run in Background',
					name: 'runInBackground',
					type: 'boolean',
					default: false,
					description:
						'Whether to start a background job and return it right away instead of waiting for the result. Read the job later with the Job resource.',
				},
				{
					displayName: 'Sandbox',
					name: 'sandbox',
					type: 'boolean',
					default: false,
					description:
						'Whether to return a free, fixed test result instead of running a real lookup. Use it to build and test workflows without using credits.',
				},
			],
		},
	];
}

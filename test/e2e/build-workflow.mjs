// Writes the end-to-end workflow and sandbox credentials that run-e2e.sh
// imports into a real n8n. Every node uses DeepSearch's public sandbox key, so
// the run is free and its results are fixed test data.
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.argv[2] ?? here;
const type = '@reloadapp/n8n-nodes-deepsearch.deepSearch';
const sandbox = { deepSearchApi: { id: 'dsE2eSandbox', name: 'DeepSearch sandbox' } };
const badKey = { deepSearchApi: { id: 'dsE2eBadKey', name: 'DeepSearch revoked key' } };

const steps = [
	[
		'Person search',
		{ resource: 'person', operation: 'search', searchType: 'name', query: 'Ada Lovelace' },
	],
	[
		'Username search',
		{
			resource: 'person',
			operation: 'search',
			searchType: 'username',
			query: 'ada',
			platforms: ['github', 'x'],
		},
	],
	[
		'Person report',
		{
			resource: 'person',
			operation: 'getReport',
			name: 'Ada Lovelace',
			additionalFields: {
				location: 'London',
				linkedProfileUrls: 'https://example.com/ada-lovelace',
			},
		},
	],
	[
		'Person question',
		{
			resource: 'person',
			operation: 'ask',
			name: 'Ada Lovelace',
			question: 'Where does she work?',
		},
	],
	['Company search', { resource: 'company', operation: 'search', query: 'openai.com' }],
	[
		'Company report',
		{
			resource: 'company',
			operation: 'getReport',
			name: 'OpenAI',
			additionalFields: { domain: 'openai.com' },
		},
	],
	['Vehicle report', { resource: 'vehicle', operation: 'getReport', vin: '1HGCM82633A004352' }],
	[
		'Vehicle report raw',
		{ resource: 'vehicle', operation: 'getReport', vin: '1HGCM82633A004352', simplify: false },
	],
	[
		'Address report',
		{ resource: 'address', operation: 'getReport', address: '350 5th Ave, New York, NY 10118' },
	],
	[
		'Image search',
		{ resource: 'image', operation: 'reverseSearch', imageUrl: 'https://example.com/photo.jpg' },
	],
	[
		'Research',
		{
			resource: 'research',
			operation: 'run',
			query: 'What changed in the Stripe API in 2026?',
			subjectType: 'general',
		},
	],
	[
		'Start company job',
		{
			resource: 'company',
			operation: 'getReport',
			name: 'OpenAI',
			options: { runInBackground: true, idempotencyKey: 'n8n-e2e-company' },
		},
	],
	['List jobs', { resource: 'job', operation: 'getAll', returnAll: false, limit: 5 }],
	[
		'Bad VIN',
		{ resource: 'vehicle', operation: 'getReport', vin: 'NOT-A-VIN' },
		{ onError: 'continueRegularOutput' },
	],
	[
		'Revoked key',
		{ resource: 'company', operation: 'search', query: 'openai.com' },
		{ onError: 'continueRegularOutput', credentials: badKey },
	],
];

const nodes = [
	{
		id: 'trigger',
		name: 'Start',
		type: 'n8n-nodes-base.manualTrigger',
		typeVersion: 1,
		position: [0, 0],
		parameters: {},
	},
];
const connections = { Start: { main: [[]] } };
steps.forEach(([name, parameters, extra = {}], index) => {
	const { credentials = sandbox, ...settings } = extra;
	nodes.push({
		id: `n${index}`,
		name,
		type,
		typeVersion: 1,
		position: [320, index * 160],
		parameters,
		credentials,
		...settings,
	});
	connections.Start.main[0].push({ node: name, type: 'main', index: 0 });
});

// A background job's ID flows into Job → Get (wait) and Job → Cancel.
const after = (from, name, parameters, y) => {
	nodes.push({
		id: name,
		name,
		type,
		typeVersion: 1,
		position: [640, y],
		parameters,
		credentials: sandbox,
	});
	connections[from] = {
		main: [[...(connections[from]?.main[0] ?? []), { node: name, type: 'main', index: 0 }]],
	};
};
after(
	'Start company job',
	'Wait for job',
	{
		resource: 'job',
		operation: 'get',
		jobId: { __rl: true, mode: 'id', value: '={{ $json.id }}' },
		waitForCompletion: true,
		maxWaitMinutes: 1,
	},
	11 * 160 - 80,
);
after(
	'Start company job',
	'Cancel job',
	{
		resource: 'job',
		operation: 'cancel',
		jobId: { __rl: true, mode: 'id', value: '={{ $json.id }}' },
	},
	11 * 160 + 80,
);

const workflow = {
	id: 'dsE2eWorkflow0001',
	name: 'DeepSearch node end-to-end',
	active: false,
	nodes,
	connections,
	settings: { executionOrder: 'v1' },
	pinData: {},
};
const credentials = [
	{
		id: 'dsE2eSandbox',
		name: 'DeepSearch sandbox',
		type: 'deepSearchApi',
		data: { apiKey: 'dsk_test_deepsearch' },
	},
	{
		id: 'dsE2eBadKey',
		name: 'DeepSearch revoked key',
		type: 'deepSearchApi',
		data: { apiKey: 'dsk_live_revoked_e2e' },
	},
];
writeFileSync(join(out, 'workflow.json'), JSON.stringify(workflow, null, '\t'));
writeFileSync(join(out, 'credentials.json'), JSON.stringify(credentials, null, '\t'));
console.log(`Wrote workflow.json and credentials.json to ${out}`);

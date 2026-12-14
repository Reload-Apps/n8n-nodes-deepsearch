// Runs the built node's execute() against a fake n8n context and canned API
// responses: no network, no n8n install. `npm test` builds first.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { test } from 'node:test';

const require = createRequire(import.meta.url);
const { DeepSearch } = require('../dist/nodes/DeepSearch/DeepSearch.node.js');
const { DeepSearchApi } = require('../dist/credentials/DeepSearchApi.credentials.js');
const { NodeApiError } = require('n8n-workflow');
const { version } = require('../package.json');

const node = {
	name: 'DeepSearch',
	type: '@reloadapp/n8n-nodes-deepsearch.deepSearch',
	typeVersion: 1,
	parameters: {},
};

/** Every property default the node declares, so tests only pass what differs. */
function defaults(params) {
	return { simplify: true, options: {}, additionalFields: {}, ...params };
}

function run(params, responses, { continueOnFail = false, items = [{ json: {} }] } = {}) {
	const requests = [];
	const queue = [...responses];
	const context = {
		getInputData: () => items,
		getNode: () => node,
		continueOnFail: () => continueOnFail,
		getNodeParameter(name, i, fallback, options) {
			const all = defaults(typeof params === 'function' ? params(i) : params);
			const value = name in all ? all[name] : fallback;
			if (options?.extractValue && value && typeof value === 'object') return value.value;
			return value;
		},
		helpers: {
			async httpRequestWithAuthentication(credential, request) {
				assert.equal(credential, 'deepSearchApi');
				requests.push(request);
				const next = queue.shift();
				assert.ok(next, `unexpected request ${request.method} ${request.url}`);
				return { statusCode: next.status ?? 200, headers: {}, body: next.body };
			},
		},
	};
	return new DeepSearch().execute
		.call(context)
		.then(([output]) => ({ output: output.map((item) => item.json), requests }));
}

const API = 'https://deepsearch.app/api/v1';
const usage = { metered: true, credits: 1 };

test('the credential sends a bearer key and tests it with a free job list', () => {
	const credential = new DeepSearchApi();
	assert.equal(credential.name, 'deepSearchApi');
	assert.equal(
		credential.authenticate.properties.headers.Authorization,
		'=Bearer {{$credentials.apiKey}}',
	);
	assert.equal(credential.properties[0].typeOptions.password, true);
	assert.deepEqual(credential.test.request, {
		baseURL: API,
		url: '/jobs',
		method: 'GET',
		qs: { limit: 1 },
	});
});

test('person search sends a JSON lookup and returns one item per match', async () => {
	const { output, requests } = await run(
		{ resource: 'person', operation: 'search', searchType: 'name', query: '  Ada Lovelace  ' },
		[
			{
				body: {
					request_id: 'r1',
					usage,
					hits: [
						{ id: 'a', name: 'Ada' },
						{ id: 'b', name: 'Ada L.' },
					],
					events: [],
				},
			},
		],
	);
	assert.equal(requests[0].method, 'POST');
	assert.equal(requests[0].url, `${API}/search`);
	assert.deepEqual(requests[0].body, { query: 'Ada Lovelace', type: 'name', format: 'json' });
	assert.equal(requests[0].headers['X-DeepSearch-Client'], `deepsearch-n8n/${version}`);
	assert.equal(requests[0].headers['Idempotency-Key'], undefined);
	assert.equal(requests[0].ignoreHttpStatusErrors, true);
	assert.deepEqual(output, [
		{ id: 'a', name: 'Ada' },
		{ id: 'b', name: 'Ada L.' },
	]);
});

test('username search sends the chosen platforms; other search types ignore them', async () => {
	const username = await run(
		{
			resource: 'person',
			operation: 'search',
			searchType: 'username',
			query: 'ada',
			platforms: ['github', 'x'],
		},
		[{ body: { hits: [] } }],
	);
	assert.deepEqual(username.requests[0].body.platforms, ['github', 'x']);
	assert.deepEqual(username.output, []);

	const email = await run(
		{
			resource: 'person',
			operation: 'search',
			searchType: 'email',
			query: 'ada@example.com',
			platforms: ['github'],
		},
		[{ body: { hits: [] } }],
	);
	assert.equal(email.requests[0].body.platforms, undefined);
});

test('person report nests the identifying fields, splits profile URLs and drops empty ones', async () => {
	const { output, requests } = await run(
		{
			resource: 'person',
			operation: 'getReport',
			name: 'Ada Lovelace',
			additionalFields: {
				id: 'hit-1',
				location: 'London',
				seedEmail: '',
				linkedProfileUrls: 'https://a.example, https://b.example ,',
				refresh: true,
			},
			options: { idempotencyKey: 'row-42', sandbox: true },
		},
		[{ body: { request_id: 'r2', dossier: { summary: 'S', sources: [] }, events: [{}] } }],
	);
	assert.equal(requests[0].url, `${API}/dossier`);
	assert.deepEqual(requests[0].body, {
		person: {
			id: 'hit-1',
			location: 'London',
			name: 'Ada Lovelace',
			linkedProfileUrls: ['https://a.example', 'https://b.example'],
		},
		refresh: true,
		format: 'json',
		sandbox: true,
	});
	assert.equal(requests[0].headers['Idempotency-Key'], 'row-42');
	assert.ok(requests[0].timeout >= 800_000, 'long reports must not time out before the API does');
	assert.deepEqual(output, [{ summary: 'S', sources: [], request_id: 'r2' }]);
});

test('ask sends one user message with optional context and returns the answer', async () => {
	const { output, requests } = await run(
		{
			resource: 'person',
			operation: 'ask',
			name: 'Ada',
			question: 'Where does she work?',
			additionalFields: { context: 'Known: mathematician' },
		},
		[
			{
				body: {
					request_id: 'r3',
					answer: 'At the Analytical Engine.',
					related_questions: ['Q'],
					events: [],
				},
			},
		],
	);
	assert.equal(requests[0].url, `${API}/chat`);
	assert.deepEqual(requests[0].body, {
		person: { name: 'Ada' },
		messages: [{ role: 'user', content: 'Where does she work?' }],
		context: 'Known: mathematician',
		format: 'json',
	});
	assert.deepEqual(output, [
		{ answer: 'At the Analytical Engine.', related_questions: ['Q'], request_id: 'r3' },
	]);
});

test('company, vehicle, address, image and research reach their endpoints', async () => {
	const cases = [
		[
			{ resource: 'company', operation: 'search', query: 'openai.com' },
			'/entity/search',
			{ query: 'openai.com' },
			{ companies: [{ id: 'c' }] },
			[{ id: 'c' }],
		],
		[
			{
				resource: 'company',
				operation: 'getReport',
				name: 'OpenAI',
				additionalFields: { domain: 'openai.com' },
			},
			'/entity/dossier',
			{ company: { domain: 'openai.com', name: 'OpenAI' } },
			{ request_id: 'r', company: { name: 'OpenAI' } },
			[{ name: 'OpenAI', request_id: 'r' }],
		],
		[
			{ resource: 'vehicle', operation: 'getReport', vin: ' 1hgcm82633a004352 ' },
			'/vin',
			{ vin: '1HGCM82633A004352' },
			{ request_id: 'r', vehicle: { make: 'Honda' } },
			[{ make: 'Honda', request_id: 'r' }],
		],
		[
			{ resource: 'address', operation: 'getReport', address: '350 5th Ave, New York' },
			'/address',
			{ address: '350 5th Ave, New York' },
			{ request_id: 'r', address: { summary: 'A' } },
			[{ summary: 'A', request_id: 'r' }],
		],
		[
			{ resource: 'image', operation: 'reverseSearch', imageUrl: 'https://example.com/a.jpg' },
			'/reverse-image',
			{ imageUrl: 'https://example.com/a.jpg' },
			{ request_id: 'r', result: { matches: [] } },
			[{ matches: [], request_id: 'r' }],
		],
		[
			{ resource: 'research', operation: 'run', query: 'What changed?', subjectType: 'general' },
			'/research',
			{ query: 'What changed?', subjectType: 'general', depth: 'deep' },
			{
				request_id: 'r',
				query: 'What changed?',
				subject_type: 'general',
				report: 'R',
				sources: [],
				related_questions: [],
				events: [],
			},
			[
				{
					query: 'What changed?',
					subject_type: 'general',
					report: 'R',
					sources: [],
					related_questions: [],
					request_id: 'r',
				},
			],
		],
	];
	for (const [params, path, body, response, expected] of cases) {
		const { output, requests } = await run(params, [{ body: response }]);
		assert.equal(requests[0].url, `${API}${path}`, path);
		assert.deepEqual(requests[0].body, { ...body, format: 'json' }, path);
		assert.deepEqual(output, expected, path);
	}
});

test('simplify off returns the whole API response', async () => {
	const body = {
		request_id: 'r',
		usage,
		metadata: { operation: 'vin' },
		vehicle: { make: 'Honda' },
		events: [{}],
	};
	const { output } = await run(
		{ resource: 'vehicle', operation: 'getReport', vin: '1HGCM82633A004352', simplify: false },
		[{ body }],
	);
	assert.deepEqual(output, [body]);
});

test('run in background creates a job with the API operation name and returns it', async () => {
	const job = {
		object: 'job',
		id: 'j1',
		status: 'queued',
		operation: 'entity_dossier',
		links: { self: '/x' },
	};
	const { output, requests } = await run(
		{
			resource: 'company',
			operation: 'getReport',
			name: 'OpenAI',
			options: { runInBackground: true, idempotencyKey: 'k1' },
		},
		[{ body: { job } }],
	);
	assert.equal(requests[0].url, `${API}/jobs`);
	assert.deepEqual(requests[0].body, {
		operation: 'entity_dossier',
		input: { company: { name: 'OpenAI' } },
	});
	assert.equal(requests[0].headers['Idempotency-Key'], 'k1');
	assert.deepEqual(output, [
		{ object: 'job', id: 'j1', status: 'queued', operation: 'entity_dossier' },
	]);
});

test('job get reads the job by ID and strips the result envelope', async () => {
	const job = {
		id: '00000000-0000-4000-8000-000000000007',
		status: 'succeeded',
		links: {},
		result: { request_id: 'r', vehicle: { make: 'Honda' }, events: [{}], metadata: {} },
	};
	const { output, requests } = await run(
		{
			resource: 'job',
			operation: 'get',
			jobId: { mode: 'id', value: job.id },
			waitForCompletion: true,
			maxWaitMinutes: 1,
		},
		[{ body: { job } }],
	);
	assert.equal(requests.length, 1, 'a finished job is not polled again');
	assert.equal(requests[0].method, 'GET');
	assert.equal(requests[0].url, `${API}/jobs/${job.id}`);
	assert.deepEqual(output, [
		{ id: job.id, status: 'succeeded', result: { request_id: 'r', vehicle: { make: 'Honda' } } },
	]);
});

test('job cancel posts to the cancel link', async () => {
	const id = '00000000-0000-4000-8000-000000000001';
	const { output, requests } = await run(
		{ resource: 'job', operation: 'cancel', jobId: { mode: 'list', value: id } },
		[{ body: { job: { id, status: 'cancelled' } } }],
	);
	assert.equal(requests[0].method, 'POST');
	assert.equal(requests[0].url, `${API}/jobs/${id}/cancel`);
	assert.deepEqual(output, [{ id, status: 'cancelled' }]);
});

test('job get many follows cursors until the limit', async () => {
	const page = (ids, next) => ({
		body: {
			jobs: ids.map((id) => ({ id, status: 'succeeded' })),
			next_cursor: next,
			has_more: !!next,
		},
	});
	const { output, requests } = await run(
		{ resource: 'job', operation: 'getAll', returnAll: false, limit: 3 },
		[page(['a', 'b'], 'c1'), page(['c', 'd'], 'c2')],
	);
	assert.deepEqual(
		requests.map((r) => r.qs),
		[{ limit: 3 }, { limit: 1, cursor: 'c1' }],
	);
	assert.deepEqual(
		output.map((job) => job.id),
		['a', 'b', 'c'],
	);

	const all = await run({ resource: 'job', operation: 'getAll', returnAll: true }, [
		page(['a'], 'c1'),
		page(['b'], null),
	]);
	assert.deepEqual(
		all.output.map((job) => job.id),
		['a', 'b'],
	);
	assert.deepEqual(
		all.requests.map((r) => r.qs.limit),
		[100, 100],
	);
});

test("API errors surface DeepSearch's own message and code", async () => {
	const error = {
		code: 'invalid_api_key',
		message:
			'The DeepSearch API key is invalid or revoked. Ask the user to create a new key at https://deepsearch.app/developers, then retry.',
		url: 'https://deepsearch.app/developers',
	};
	await assert.rejects(
		run({ resource: 'company', operation: 'search', query: 'x' }, [
			{ status: 401, body: { error } },
		]),
		(thrown) => {
			assert.ok(thrown instanceof NodeApiError);
			assert.equal(thrown.message, error.message);
			assert.equal(thrown.httpCode, '401');
			assert.match(thrown.description, /invalid_api_key/);
			return true;
		},
	);
});

test('continue on fail turns each error into an item and keeps going', async () => {
	const vins = ['BAD-VIN', '1HGCM82633A004352', '1HGCM82633A004352'];
	const { output, requests } = await run(
		(i) => ({ resource: 'vehicle', operation: 'getReport', vin: vins[i] }),
		[
			{
				status: 402,
				body: {
					error: { code: 'insufficient_credits', message: 'The account has no credits left.' },
				},
			},
			{ body: { request_id: 'r', vehicle: { make: 'Honda' } } },
		],
		{ continueOnFail: true, items: [{ json: {} }, { json: {} }, { json: {} }] },
	);
	assert.equal(requests.length, 2, 'an invalid VIN is rejected before any request');
	assert.deepEqual(output, [
		{ error: '"BADVIN" is not a valid VIN' },
		{ error: 'The account has no credits left.' },
		{ make: 'Honda', request_id: 'r' },
	]);
});

test('more than eight platforms is refused before any request', async () => {
	await assert.rejects(
		run(
			{
				resource: 'person',
				operation: 'search',
				searchType: 'username',
				query: 'ada',
				platforms: [
					'github',
					'x',
					'reddit',
					'tiktok',
					'twitch',
					'threads',
					'medium',
					'youtube',
					'bluesky',
				],
			},
			[],
		),
		/Choose up to 8 platforms/,
	);
});

test('the node description is usable as an AI tool and every operation has an action', () => {
	const { description } = new DeepSearch();
	assert.equal(description.usableAsTool, true);
	const operations = description.properties.filter((property) => property.name === 'operation');
	assert.equal(operations.length, 7);
	for (const property of operations) {
		for (const option of property.options)
			assert.ok(option.action, `${option.name} needs an action`);
	}
});

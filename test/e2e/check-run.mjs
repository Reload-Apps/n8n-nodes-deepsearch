// Checks the n8n execution log that run-e2e.sh captured: every DeepSearch node
// ran, returned the sandbox fixtures in the simplified shape, and the two error
// cases produced readable messages instead of stopping the workflow.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const log = readFileSync(process.argv[2], 'utf8');
const marker = log.indexOf('Execution was successful');
assert.ok(marker >= 0, `n8n did not finish the workflow:\n${log.slice(-2000)}`);
const run = JSON.parse(log.slice(log.indexOf('{', marker)));
const runData = run.data.resultData.runData;

const items = (name) => {
	assert.ok(runData[name], `${name} did not run`);
	assert.equal(runData[name][0].executionStatus, 'success', `${name} failed`);
	return runData[name][0].data.main[0].map((item) => item.json);
};
const one = (name) => {
	const output = items(name);
	assert.equal(output.length, 1, `${name} should return one item`);
	return output[0];
};

const checks = {
	'Person search': () => assert.equal(one('Person search').name, 'Ada Lovelace'),
	'Username search': () => assert.equal(one('Username search').primaryUsername, 'ada'),
	'Person report': () =>
		assert.ok(one('Person report').summary && one('Person report').sources.length),
	'Person question': () => assert.match(one('Person question').answer, /Ada Lovelace/),
	'Company search': () => assert.equal(one('Company search').kind, 'company'),
	'Company report': () => assert.ok(one('Company report').name),
	'Vehicle report': () => assert.equal(one('Vehicle report').vin, '1HGCM82633A004352'),
	'Vehicle report raw': () => assert.ok(Array.isArray(one('Vehicle report raw').events)),
	'Address report': () => assert.ok(one('Address report').summary !== undefined),
	'Image search': () => assert.ok(Array.isArray(one('Image search').matches)),
	Research: () => assert.ok(one('Research').report && one('Research').sources.length),
	'Start company job': () => assert.equal(one('Start company job').object, 'job'),
	'Wait for job': () => assert.equal(one('Wait for job').status, 'succeeded'),
	'Cancel job': () => assert.ok(one('Cancel job').id),
	'List jobs': () => assert.ok(Array.isArray(items('List jobs'))),
	'Bad VIN': () => assert.match(one('Bad VIN').error, /is not a valid VIN/),
	'Revoked key': () => assert.match(one('Revoked key').error, /invalid or revoked/),
};

let failed = 0;
for (const [name, check] of Object.entries(checks)) {
	try {
		check();
		console.log(`ok    ${name}`);
	} catch (error) {
		failed++;
		console.log(`FAIL  ${name}: ${error.message}`);
	}
}
console.log(
	`\n${Object.keys(checks).length - failed}/${Object.keys(checks).length} DeepSearch steps passed in n8n`,
);
process.exit(failed ? 1 : 0);

import type { INodeProperties } from 'n8n-workflow';
import { runFields } from './shared';

const PLATFORMS = [
	['Bluesky', 'bluesky'],
	['Facebook', 'facebook'],
	['GitHub', 'github'],
	['Instagram', 'instagram'],
	['LinkedIn', 'linkedin'],
	['Mastodon', 'mastodon'],
	['Medium', 'medium'],
	['Other', 'other'],
	['Personal Website', 'personal_website'],
	['Pinterest', 'pinterest'],
	['Reddit', 'reddit'],
	['Snapchat', 'snapchat'],
	['Substack', 'substack'],
	['Telegram', 'telegram'],
	['Threads', 'threads'],
	['TikTok', 'tiktok'],
	['Twitch', 'twitch'],
	['X', 'x'],
	['YouTube', 'youtube'],
].map(([name, value]) => ({ name, value }));

export const personOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['person'] } },
		options: [
			{
				name: 'Ask',
				value: 'ask',
				description: 'Ask a question about a person and get an answer from public sources',
				action: 'Ask a question about a person',
			},
			{
				name: 'Get Report',
				value: 'getReport',
				description:
					'Build a sourced report on one person: identity, profiles, work and public records',
				action: 'Get a person report',
			},
			{
				name: 'Search',
				value: 'search',
				description: 'Find people by name, phone number, email address or username',
				action: 'Search for people',
			},
		],
		default: 'search',
	},
];

export const personFields: INodeProperties[] = [
	// person:search
	{
		displayName: 'Search By',
		name: 'searchType',
		type: 'options',
		required: true,
		displayOptions: { show: { resource: ['person'], operation: ['search'] } },
		options: [
			{ name: 'Email', value: 'email' },
			{ name: 'Name', value: 'name' },
			{ name: 'Phone', value: 'phone' },
			{ name: 'Username', value: 'username' },
		],
		default: 'name',
		description: 'What the query is',
	},
	{
		displayName: 'Query',
		name: 'query',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Ada Lovelace, London',
		displayOptions: { show: { resource: ['person'], operation: ['search'] } },
		description:
			'The name, phone number, email address or username to look up. Add a city or employer to a name to narrow the results.',
	},
	{
		displayName: 'Platforms',
		name: 'platforms',
		type: 'multiOptions',
		options: PLATFORMS,
		default: [],
		displayOptions: {
			show: { resource: ['person'], operation: ['search'], searchType: ['username'] },
		},
		description:
			'Check the username on these platforms only. Leave empty to check all supported platforms. Choose up to 8.',
	},

	// person:getReport and person:ask
	{
		displayName: 'Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. Ada Lovelace',
		displayOptions: { show: { resource: ['person'], operation: ['getReport', 'ask'] } },
		description:
			'Full name of the person. Map it from a Person → Search result for the best match.',
	},
	{
		displayName: 'Question',
		name: 'question',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		placeholder: 'e.g. Where does she work now?',
		displayOptions: { show: { resource: ['person'], operation: ['ask'] } },
		description: 'The question to answer about this person',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['person'], operation: ['ask'] } },
		options: [
			{
				displayName: 'Context',
				name: 'context',
				type: 'string',
				typeOptions: { rows: 4 },
				default: '',
				description:
					'What you already know about the person, such as a Get Report summary, so the answer builds on it',
			},
		],
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['person'], operation: ['getReport'] } },
		description:
			'Details that identify the person. Each one you map from a Person → Search result makes the report more accurate.',
		options: [
			{
				displayName: 'Age',
				name: 'age',
				type: 'number',
				typeOptions: { minValue: 13, maxValue: 120 },
				default: 30,
				description: 'Approximate age of the person',
			},
			{
				displayName: 'Email',
				name: 'seedEmail',
				type: 'string',
				placeholder: 'name@email.com',
				default: '',
				description: 'An email address the person is known to use',
			},
			{
				displayName: 'Headline',
				name: 'headline',
				type: 'string',
				default: '',
				description: 'Role or short description, such as "Mathematician · London"',
			},
			{
				displayName: 'Linked Profile URLs',
				name: 'linkedProfileUrls',
				type: 'string',
				default: '',
				description: 'Other profile URLs of the same person, separated by commas (up to 32)',
			},
			{
				displayName: 'Location',
				name: 'location',
				type: 'string',
				default: '',
				description: 'City, region or country where the person lives or works',
			},
			{
				displayName: 'Phone',
				name: 'seedPhone',
				type: 'string',
				default: '',
				description: 'A phone number the person is known to use, with country code',
			},
			{
				displayName: 'Primary Platform',
				name: 'primaryPlatform',
				type: 'options',
				options: PLATFORMS,
				default: 'linkedin',
				description: 'The platform of the primary profile',
			},
			{
				displayName: 'Primary Profile URL',
				name: 'primaryUrl',
				type: 'string',
				default: '',
				description: 'URL of the profile that identifies the person best',
			},
			{
				displayName: 'Primary Username',
				name: 'primaryUsername',
				type: 'string',
				default: '',
				description: 'Username on the primary platform',
			},
			{
				displayName: 'Refresh',
				name: 'refresh',
				type: 'boolean',
				default: false,
				description: 'Whether to build a new report instead of returning a recent saved one',
			},
			{
				displayName: 'Search Result ID',
				name: 'id',
				type: 'string',
				default: '',
				description: 'The ID of a Person → Search result, which links the report to that match',
			},
		],
	},
	...runFields('person', ['search', 'getReport', 'ask']),
];

import type { INodeProperties } from 'n8n-workflow';
import { runFields } from './shared';

export const companyOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['company'] } },
		options: [
			{
				name: 'Get Report',
				value: 'getReport',
				description:
					'Build a sourced report on one company: registration, status, people, locations, contacts and news',
				action: 'Get a company report',
			},
			{
				name: 'Search',
				value: 'search',
				description: 'Find companies by name or website domain',
				action: 'Search for companies',
			},
		],
		default: 'search',
	},
];

export const companyFields: INodeProperties[] = [
	{
		displayName: 'Query',
		name: 'query',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. openai.com',
		displayOptions: { show: { resource: ['company'], operation: ['search'] } },
		description: 'A company name or website domain',
	},
	{
		displayName: 'Company Name',
		name: 'name',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. OpenAI',
		displayOptions: { show: { resource: ['company'], operation: ['getReport'] } },
		description: 'Name of the company. Map it from a Company → Search result for the best match.',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['company'], operation: ['getReport'] } },
		description: 'Details that identify the company. Each one makes the report more accurate.',
		options: [
			{
				displayName: 'Domain',
				name: 'domain',
				type: 'string',
				default: '',
				placeholder: 'example.com',
				description: 'The company website domain, without https:// or a path',
			},
			{
				displayName: 'Jurisdiction',
				name: 'jurisdiction',
				type: 'string',
				default: '',
				placeholder: 'e.g. Delaware, US',
				description: 'Country, state or registry where the company is registered',
			},
			{
				displayName: 'Legal Name',
				name: 'legalName',
				type: 'string',
				default: '',
				description: 'The registered legal name, if it differs from the trading name',
			},
			{
				displayName: 'Refresh',
				name: 'refresh',
				type: 'boolean',
				default: false,
				description: 'Whether to build a new report instead of returning a recent saved one',
			},
			{
				displayName: 'Registry ID',
				name: 'seedRegistryId',
				type: 'string',
				default: '',
				description: 'The company number in its official registry',
			},
			{
				displayName: 'Registry Source',
				name: 'seedRegistrySource',
				type: 'string',
				default: '',
				placeholder: 'e.g. companies_house',
				description: 'The registry the Registry ID belongs to',
			},
			{
				displayName: 'Search Result ID',
				name: 'id',
				type: 'string',
				default: '',
				description: 'The ID of a Company → Search result, which links the report to that match',
			},
		],
	},
	...runFields('company', ['search', 'getReport']),
];

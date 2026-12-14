import type { INodeProperties } from 'n8n-workflow';
import { runFields } from './shared';

// Vehicle, address, image and research each have a single operation.

export const vehicleOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['vehicle'] } },
		options: [
			{
				name: 'Get Report',
				value: 'getReport',
				description:
					'Build a sourced vehicle report from a VIN: specs, recalls, safety ratings and history records',
				action: 'Get a vehicle report',
			},
		],
		default: 'getReport',
	},
];

export const vehicleFields: INodeProperties[] = [
	{
		displayName: 'VIN',
		name: 'vin',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 1HGCM82633A004352',
		displayOptions: { show: { resource: ['vehicle'], operation: ['getReport'] } },
		description: 'The 17-character vehicle identification number. It never contains I, O or Q.',
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: { show: { resource: ['vehicle'], operation: ['getReport'] } },
		options: [
			{
				displayName: 'Refresh',
				name: 'refresh',
				type: 'boolean',
				default: false,
				description: 'Whether to build a new report instead of returning a recent saved one',
			},
		],
	},
	...runFields('vehicle', ['getReport']),
];

export const addressOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['address'] } },
		options: [
			{
				name: 'Get Report',
				value: 'getReport',
				description:
					'Build a sourced report on a street address: the area, the building, businesses registered there and public mentions',
				action: 'Get an address report',
			},
		],
		default: 'getReport',
	},
];

export const addressFields: INodeProperties[] = [
	{
		displayName: 'Address',
		name: 'address',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 350 5th Ave, New York, NY 10118',
		displayOptions: { show: { resource: ['address'], operation: ['getReport'] } },
		description: 'The full street address, including the city',
	},
	...runFields('address', ['getReport']),
];

export const imageOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['image'] } },
		options: [
			{
				name: 'Reverse Search',
				value: 'reverseSearch',
				description: 'Find web pages where a photo appears, and visually similar photos',
				action: 'Reverse search an image',
			},
		],
		default: 'reverseSearch',
	},
];

export const imageFields: INodeProperties[] = [
	{
		displayName: 'Image URL',
		name: 'imageUrl',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'https://example.com/photo.jpg',
		displayOptions: { show: { resource: ['image'], operation: ['reverseSearch'] } },
		description: 'A public HTTPS URL of the image to search for',
	},
	...runFields('image', ['reverseSearch']),
];

export const researchOperations: INodeProperties[] = [
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: { show: { resource: ['research'] } },
		options: [
			{
				name: 'Run',
				value: 'run',
				description:
					'Research a question across the web and get a written report with cited sources. Takes a few minutes.',
				action: 'Run research on a question',
			},
		],
		default: 'run',
	},
];

export const researchFields: INodeProperties[] = [
	{
		displayName: 'Question',
		name: 'query',
		type: 'string',
		typeOptions: { rows: 3 },
		required: true,
		default: '',
		placeholder: 'e.g. What changed in the EU AI Act obligations for 2026?',
		displayOptions: { show: { resource: ['research'], operation: ['run'] } },
		description: 'What to research, in plain language (up to 1,000 characters)',
	},
	{
		displayName: 'Subject',
		name: 'subjectType',
		type: 'options',
		displayOptions: { show: { resource: ['research'], operation: ['run'] } },
		options: [
			{
				name: 'Company',
				value: 'company',
				description: 'The question is about one company',
			},
			{
				name: 'General',
				value: 'general',
				description: 'Any topic',
			},
			{
				name: 'Vehicle',
				value: 'vin',
				description: 'The question is about one vehicle',
			},
		],
		default: 'general',
		description: 'What the question is about, which decides the sources DeepSearch checks first',
	},
	...runFields('research', ['run']),
];

import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';

export class DeepSearchApi implements ICredentialType {
	name = 'deepSearchApi';

	displayName = 'DeepSearch API';

	icon: Icon = { light: 'file:../icons/deepsearch.svg', dark: 'file:../icons/deepsearch.dark.svg' };

	documentationUrl = 'https://deepsearch.app/api/docs';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'Your DeepSearch API key. Create one at https://deepsearch.app/developers. To try the node without an account or charges, use the public sandbox key dsk_test_deepsearch, which returns test results.',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	// Listing jobs needs a valid key but runs no lookup and costs nothing.
	test: ICredentialTestRequest = {
		request: {
			baseURL: 'https://deepsearch.app/api/v1',
			url: '/jobs',
			method: 'GET',
			qs: { limit: 1 },
		},
	};
}

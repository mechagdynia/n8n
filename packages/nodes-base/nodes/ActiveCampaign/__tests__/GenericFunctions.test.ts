import type { IDataObject, IExecuteFunctions } from 'n8n-workflow';
import { requestPath } from 'n8n-workflow';
import type { Mocked } from 'vitest';

import { activeCampaignApiRequest, activeCampaignApiRequestAllItems } from '../GenericFunctions';

describe('ActiveCampaign GenericFunctions', () => {
	const requestWithAuthentication = vi.fn();

	const executeFunctions = {
		getCredentials: vi.fn(),
		getNode: vi.fn(),
		helpers: { requestWithAuthentication },
	} as unknown as Mocked<IExecuteFunctions>;

	beforeEach(() => {
		vi.clearAllMocks();
		requestWithAuthentication.mockResolvedValue({});
		executeFunctions.getCredentials.mockResolvedValue({
			apiUrl: 'https://n8n-test.api-us1.com',
		});
	});

	it('should encode path values as a single segment', async () => {
		const contactId = '101/notes?x=1';

		await activeCampaignApiRequest.call(
			executeFunctions,
			'GET',
			requestPath`/api/3/contacts/${contactId}`,
			{},
		);

		const [, options] = requestWithAuthentication.mock.calls[0];
		expect(String(options.uri)).toBe(
			'https://n8n-test.api-us1.com/api/3/contacts/101%2Fnotes%3Fx=1',
		);
	});

	describe('activeCampaignApiRequestAllItems', () => {
		const contactsEndpoint = requestPath`/api/3/contacts`;

		// A pagination loop that never advances holds the worker until Vitest kills it, and that
		// hides the assertion which shows the bug. Record each call's offset inside the mock,
		// because the shared query object keeps mutating. Then stop after a fixed number of
		// requests, so a runaway loop fails with a clear message instead of a dead worker.
		const recordPages = (limit: number, response: IDataObject) => {
			const offsets: number[] = [];
			let calls = 0;
			requestWithAuthentication.mockImplementation(async (_method, options) => {
				calls++;
				if (calls > limit) throw new Error(`stopped after ${limit} requests`);
				offsets.push(options.qs.offset);
				return response;
			});
			return offsets;
		};

		it('should return one raw item per request and stop when no data key is set', async () => {
			const offsets = recordPages(5, { meta: { total: '3' } });

			const result = await activeCampaignApiRequestAllItems.call(
				executeFunctions,
				'GET',
				contactsEndpoint,
				{},
			);

			expect(result).toHaveLength(3);
			expect(offsets).toEqual([0, 1, 2]);
		});

		it('should accumulate the records of every page when a data key is set', async () => {
			const offsets: number[] = [];
			requestWithAuthentication.mockImplementation(async (_method, options) => {
				offsets.push(options.qs.offset);
				if (offsets.length === 1) {
					return { meta: { total: '3' }, contacts: [{ id: 1 }, { id: 2 }] };
				}
				return { meta: { total: '3' }, contacts: [{ id: 3 }] };
			});

			const result = await activeCampaignApiRequestAllItems.call(
				executeFunctions,
				'GET',
				contactsEndpoint,
				{},
				undefined,
				'contacts',
			);

			expect(result).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }]);
			expect(offsets).toEqual([0, 2]);
		});
	});
});

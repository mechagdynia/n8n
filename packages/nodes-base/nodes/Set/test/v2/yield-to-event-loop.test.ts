import type { IDataObject, IExecuteFunctions, INode, INodeExecutionData } from 'n8n-workflow';
import get from 'lodash/get';
import { constructExecutionMetaData } from 'n8n-core';

import { SetV2 } from '../../v2/SetV2.node';

// A long mapping run held the event loop, so timers only ran after the node
// finished. A queue worker needs those timers to renew job locks.

const node: INode = {
	id: 'map',
	name: 'Map',
	type: 'n8n-nodes-base.set',
	typeVersion: 3.5,
	position: [0, 0],
	parameters: {
		mode: 'manual',
		includeOtherFields: false,
		options: {},
		assignments: { assignments: [] },
	},
};

const createMockExecuteFunctions = (
	parameters: IDataObject,
	items: INodeExecutionData[],
): IExecuteFunctions =>
	({
		getNodeParameter(
			parameterName: string,
			_itemIndex: number,
			fallbackValue?: unknown,
			options?: { extractValue?: boolean },
		) {
			const parameter = options?.extractValue ? `${parameterName}.value` : parameterName;
			return get(parameters, parameter, fallbackValue);
		},
		getNode: () => node,
		getWorkflowSettings: () => ({}),
		getMode: () => 'manual',
		getInputData: () => items,
		getInputConnectionData: async () => undefined,
		helpers: { constructExecutionMetaData },
		continueOnFail: () => false,
	}) as unknown as IExecuteFunctions;

const runNode = async (itemCount: number, fieldCount: number) => {
	const assignments = Array.from({ length: fieldCount }, (_, column) => ({
		id: String(column),
		name: `out${column}`,
		type: 'number',
		value: `={{ $json.f${column} }}`,
	}));

	const items: INodeExecutionData[] = Array.from({ length: itemCount }, (_, row) => ({
		json: Object.fromEntries(assignments.map((_, column) => [`f${column}`, row + column])),
	}));

	const executeFunctions = createMockExecuteFunctions(
		{
			mode: 'manual',
			includeOtherFields: false,
			options: {},
			'assignments.assignments': assignments,
			'fields.values': assignments,
		},
		items,
	);

	const setNode = new SetV2({
		name: 'set',
		displayName: 'Edit Fields',
		group: ['input'],
		description: 'Sets fields on items',
	});
	return await setNode.execute.call(executeFunctions);
};

describe('Edit Fields event loop responsiveness', () => {
	it('should let timers run while it maps a large batch', async () => {
		const itemCount = 2000;
		const fieldCount = 50;

		let ticks = 0;
		const timer = setInterval(() => ticks++, 1);

		const [result] = await runNode(itemCount, fieldCount);
		clearInterval(timer);

		expect(result).toHaveLength(itemCount);
		// The batch awaits each item in turn. Without a yield, the event loop stays
		// blocked and the 1ms interval never fires during the run.
		expect(ticks).toBeGreaterThan(0);
	});
});

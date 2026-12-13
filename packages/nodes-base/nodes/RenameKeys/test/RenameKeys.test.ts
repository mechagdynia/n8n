import { NodeTestHarness } from '@nodes-testing/node-test-harness';
import type { IDataObject } from 'n8n-workflow';

describe('Test Rename Keys Node', () => {
	const testHarness = new NodeTestHarness();
	testHarness.setupTests();

	describe('renames scoped to item data', () => {
		const marker = 'n8nRenameKeysMarker';
		const added = 'n8nRenameKeysAdded';

		const workflow = (keys: Array<{ currentKey: string; newKey: string }>) => ({
			nodes: [
				{
					id: 'rename',
					name: 'Rename Keys',
					type: 'n8n-nodes-base.renameKeys',
					typeVersion: 1,
					position: [0, 0] as [number, number],
					parameters: { keys: { key: keys }, additionalOptions: {} },
				},
			],
			connections: {},
		});

		const trigger = (json: IDataObject) => ({ mode: 'manual' as const, input: { json } });

		beforeEach(() => {
			Object.defineProperty(Object, marker, { value: 1, configurable: true, writable: true });
		});

		afterEach(() => {
			Reflect.deleteProperty(Object, marker);
			Reflect.deleteProperty(Object, added);
		});

		testHarness.setupTest({
			description: 'should only rename own properties of the item',
			input: {
				workflowData: workflow([
					{ currentKey: 'constructor', newKey: 'f' },
					{ currentKey: '__proto__', newKey: 'g' },
				]),
			},
			output: { nodeData: { 'Rename Keys': [[{ json: {} }]] } },
		});

		for (const [action, newKey] of [
			['remove', 'g'],
			['write', `f.${added}`],
		]) {
			testHarness.setupTest(
				{
					description: `should not ${action} properties of non-data values in the item`,
					input: { workflowData: workflow([{ currentKey: `f.${marker}`, newKey }]) },
					trigger: trigger({ f: Object as unknown as IDataObject }),
					output: { nodeData: {} },
				},
				{
					customAssertions: () => {
						expect(Object.hasOwn(Object, marker)).toBe(true);
						expect(Object.hasOwn(Object, added)).toBe(false);
					},
				},
			);
		}
	});

	describe('renames that share a key', () => {
		const workflow = (keys: Array<{ currentKey: string; newKey: string }>) => ({
			nodes: [
				{
					id: 'rename',
					name: 'Rename Keys',
					type: 'n8n-nodes-base.renameKeys',
					typeVersion: 1,
					position: [0, 0] as [number, number],
					parameters: { keys: { key: keys }, additionalOptions: {} },
				},
			],
			connections: {},
		});

		for (const [description, keys, expected] of [
			[
				'should keep both values when two renames swap two keys',
				[
					{ currentKey: 'a', newKey: 'b' },
					{ currentKey: 'b', newKey: 'a' },
				],
				{ a: 2, b: 1 },
			],
			[
				'should keep both values when a rename targets a key that another rename writes',
				[
					{ currentKey: 'a', newKey: 'b' },
					{ currentKey: 'b', newKey: 'c' },
				],
				{ b: 1, c: 2 },
			],
			[
				'should let the last rename win when two renames write the same key',
				[
					{ currentKey: 'a', newKey: 'x' },
					{ currentKey: 'b', newKey: 'x' },
				],
				{ x: 2 },
			],
			[
				'should rename one key to two keys when two renames read the same key',
				[
					{ currentKey: 'a', newKey: 'b' },
					{ currentKey: 'a', newKey: 'c' },
				],
				{ b: 1, c: 1 },
			],
		] as const) {
			testHarness.setupTest({
				description,
				input: {
					workflowData: workflow(keys as unknown as Array<{ currentKey: string; newKey: string }>),
				},
				trigger: { mode: 'manual', input: { json: { a: 1, b: 2 } } },
				output: { nodeData: { 'Rename Keys': [[{ json: expected }]] } },
			});
		}
	});
});

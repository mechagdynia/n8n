import type { Document } from '@langchain/core/documents';
import type { TextSplitter } from '@langchain/textsplitters';
import type { IBinaryData, IExecuteFunctions, INode, INodeExecutionData } from 'n8n-workflow';
import { BINARY_ENCODING, NodeOperationError } from 'n8n-workflow';
import { Readable } from 'stream';
import type { Mock } from 'vitest';
import type { DeepMockProxy } from 'vitest-mock-extended';

import * as helpers from 'src/utils/helpers';
import { N8nBinaryLoader } from 'src/utils/n8n-binary-loader';

// Mock the helpers module
vi.mock('src/utils/helpers', () => ({
	getMetadataFiltersValues: vi.fn(),
}));

// Mock LangChain loaders
vi.mock('@langchain/classic/document_loaders/fs/json', () => ({
	JSONLoader: vi.fn(function () {
		return {
			load: vi.fn().mockResolvedValue([{ pageContent: 'json content', metadata: {} }]),
		};
	}),
}));

vi.mock('@langchain/classic/document_loaders/fs/text', () => ({
	TextLoader: vi.fn(function () {
		return {
			load: vi.fn().mockResolvedValue([{ pageContent: 'text content', metadata: {} }]),
		};
	}),
}));

vi.mock('@langchain/community/document_loaders/fs/csv', () => ({
	CSVLoader: vi.fn(function () {
		return {
			load: vi.fn().mockResolvedValue([{ pageContent: 'csv content', metadata: {} }]),
		};
	}),
}));

vi.mock('@langchain/community/document_loaders/fs/docx', () => ({
	DocxLoader: vi.fn(function () {
		return {
			load: vi.fn().mockResolvedValue([{ pageContent: 'docx content', metadata: {} }]),
		};
	}),
}));

vi.mock('@langchain/community/document_loaders/fs/epub', () => ({
	EPubLoader: vi.fn(function () {
		return {
			load: vi.fn().mockResolvedValue([{ pageContent: 'epub content', metadata: {} }]),
		};
	}),
}));

vi.mock('src/utils/loaders/n8n-pdf-loader', () => ({
	N8nPdfLoader: vi.fn(function () {
		return {
			load: vi.fn().mockResolvedValue([{ pageContent: 'pdf content', metadata: {} }]),
		};
	}),
}));

const getMetadataFiltersValues = helpers.getMetadataFiltersValues as unknown as Mock;

describe('N8nBinaryLoader', () => {
	let mockContext: DeepMockProxy<IExecuteFunctions>;
	let mockNode: INode;

	beforeEach(() => {
		mockNode = {
			id: 'test-node',
			name: 'Test Node',
			type: 'n8n-nodes-base.testNode',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		};

		mockContext = {
			getNode: vi.fn().mockReturnValue(mockNode),
			getNodeParameter: vi.fn(),
			getInputData: vi.fn().mockReturnValue([]),
			helpers: {
				assertBinaryData: vi.fn(),
				binaryToBuffer: vi.fn(),
				getBinaryStream: vi.fn(),
			},
		} as unknown as DeepMockProxy<IExecuteFunctions>;

		getMetadataFiltersValues.mockReturnValue(undefined);
	});

	afterEach(() => {
		vi.clearAllMocks();
	});

	describe('constructor', () => {
		it('should create instance with default parameters', () => {
			const loader = new N8nBinaryLoader(mockContext);
			expect(loader).toBeInstanceOf(N8nBinaryLoader);
		});

		it('should create instance with all parameters', () => {
			const mockSplitter = {} as TextSplitter;
			const loader = new N8nBinaryLoader(mockContext, 'prefix.', 'binaryKey', mockSplitter);
			expect(loader).toBeInstanceOf(N8nBinaryLoader);
		});
	});

	describe('processAll', () => {
		it('should return empty array for undefined items', async () => {
			const loader = new N8nBinaryLoader(mockContext);
			const result = await loader.processAll(undefined);

			expect(result).toEqual([]);
		});

		it('should return empty array for empty items', async () => {
			const loader = new N8nBinaryLoader(mockContext);
			const result = await loader.processAll([]);

			expect(result).toEqual([]);
		});

		it('should process multiple items', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'textLoader';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'text/plain',
				data: Buffer.from('test content').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const items: INodeExecutionData[] = [
				{ json: {}, binary: { file: mockBinaryData } },
				{ json: {}, binary: { file: mockBinaryData } },
			];

			const loader = new N8nBinaryLoader(mockContext, '', 'file');
			const result = await loader.processAll(items);

			expect(result).toBeInstanceOf(Array);
		});
	});

	describe('processItem - singleFile mode', () => {
		it('should process text file', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'textLoader';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'text/plain',
				data: Buffer.from('test content').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { data: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'data');
			const result = await loader.processItem(item, 0);

			expect(result).toBeInstanceOf(Array);
			expect(mockContext.helpers.assertBinaryData).toHaveBeenCalledWith(0, 'data');
		});

		it('should process PDF file', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'pdfLoader';
				if (param === 'splitPages') return false;
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'application/pdf',
				data: Buffer.from('fake pdf content').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { document: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'document');
			const result = await loader.processItem(item, 0);

			expect(result).toBeInstanceOf(Array);
			expect(mockContext.getNodeParameter).toHaveBeenCalledWith('splitPages', 0, false);
		});

		it('should process CSV file with options', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'csvLoader';
				if (param === 'column') return 'text';
				if (param === 'separator') return ';';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'text/csv',
				data: Buffer.from('col1;col2\nval1;val2').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { csv: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'csv');
			const result = await loader.processItem(item, 0);

			expect(result).toBeInstanceOf(Array);
			expect(mockContext.getNodeParameter).toHaveBeenCalledWith('column', 0, null);
			expect(mockContext.getNodeParameter).toHaveBeenCalledWith('separator', 0, ',');
		});

		it('should process JSON file with pointers', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'jsonLoader';
				if (param === 'pointers') return '/data, /items';
				return undefined;
			});

			const jsonData = JSON.stringify({ data: 'test', items: ['item1', 'item2'] });
			const mockBinaryData: IBinaryData = {
				mimeType: 'application/json',
				data: Buffer.from(jsonData).toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { json: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'json');
			const result = await loader.processItem(item, 0);

			expect(result).toBeInstanceOf(Array);
			expect(mockContext.getNodeParameter).toHaveBeenCalledWith('pointers', 0, '');
		});
	});

	describe('processItem - allInputData mode', () => {
		it('should process all binary data from input', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'allInputData';
				if (param === 'loader') return 'auto';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'text/plain',
				data: Buffer.from('test').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);
			mockContext.getInputData.mockReturnValue([
				{
					json: {},
					binary: {
						file1: mockBinaryData,
						file2: mockBinaryData,
					},
				},
			]);

			const item: INodeExecutionData = {
				json: {},
				binary: {
					file1: mockBinaryData,
					file2: mockBinaryData,
				},
			};

			const loader = new N8nBinaryLoader(mockContext);
			const result = await loader.processItem(item, 0);

			expect(result).toBeInstanceOf(Array);
			expect(mockContext.getInputData).toHaveBeenCalled();
		});

		it('should handle empty binary data in allInputData mode', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'allInputData';
				return undefined;
			});

			mockContext.getInputData.mockReturnValue([{ json: {} }]);

			const item: INodeExecutionData = {
				json: {},
			};

			const loader = new N8nBinaryLoader(mockContext);
			const result = await loader.processItem(item, 0);

			expect(result).toEqual([]);
		});
	});

	describe('processItem with an explicit mode', () => {
		// The Summarization Chain has no binaryMode parameter. When the fallback allInputData
		// mode ran there, each item summarized a copy of every input item's file, and items
		// with other binary key names failed. An explicit singleFile mode must fix both cases.
		// The node parameter read returns its fallback 'allInputData', as on the real node.
		const textBinary = (content: string): IBinaryData => ({
			mimeType: 'text/plain',
			data: Buffer.from(content).toString(BINARY_ENCODING),
		});

		const mockSummarizationContext = () => {
			mockContext.getNodeParameter.mockImplementation(((
				param: string,
				_itemIndex: number,
				fallback?: unknown,
			) => {
				if (param === 'binaryMode') return fallback;
				if (param === 'loader') return 'textLoader';
				return undefined;
			}) as typeof mockContext.getNodeParameter);
			mockContext.helpers.assertBinaryData.mockReturnValue(textBinary('AAA'));
		};

		it('should load only the configured key of the current item when the mode is singleFile', async () => {
			mockSummarizationContext();
			mockContext.getInputData.mockReturnValue([
				{ json: {}, binary: { data: textBinary('AAA') } },
				{ json: {}, binary: { data: textBinary('BBB') } },
			]);

			const loader = new N8nBinaryLoader(mockContext, 'options.', 'data', undefined, 'singleFile');
			const result = await loader.processItem({ json: {}, binary: { data: textBinary('AAA') } }, 0);

			expect(result).toBeInstanceOf(Array);
			// The all-input loop would read all input items and process each binary key of the
			// current item, which duplicates documents and ignores the configured key.
			expect(mockContext.getInputData).not.toHaveBeenCalled();
			expect(mockContext.helpers.assertBinaryData).toHaveBeenCalledTimes(1);
			expect(mockContext.helpers.assertBinaryData).toHaveBeenCalledWith(0, 'data');
		});

		it('should ignore other binary keys on the item in singleFile mode', async () => {
			mockSummarizationContext();

			const item: INodeExecutionData = {
				json: {},
				binary: { data: textBinary('AAA'), extra: textBinary('XXX') },
			};

			const loader = new N8nBinaryLoader(mockContext, 'options.', 'data', undefined, 'singleFile');
			await loader.processItem(item, 0);

			// In allInputData mode both keys would load, so two calls are made.
			expect(mockContext.helpers.assertBinaryData).toHaveBeenCalledTimes(1);
			expect(mockContext.helpers.assertBinaryData).toHaveBeenCalledWith(0, 'data');
		});
	});

	describe('validateMimeType', () => {
		it('should throw error when loader does not match mime type', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'pdfLoader';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'text/plain', // Wrong mime type for pdfLoader
				data: Buffer.from('test').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { file: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'file');

			await expect(loader.processItem(item, 0)).rejects.toThrow(NodeOperationError);
			await expect(loader.processItem(item, 0)).rejects.toThrow(
				"Mime type doesn't match selected loader",
			);
		});

		it('should throw error for unsupported mime type', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'auto';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'video/mp4', // Unsupported mime type
				data: Buffer.from('test').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { file: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'file');

			await expect(loader.processItem(item, 0)).rejects.toThrow(NodeOperationError);
			await expect(loader.processItem(item, 0)).rejects.toThrow('Unsupported mime type');
		});

		it('should accept valid mime type for auto loader', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'auto';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'text/plain',
				data: Buffer.from('test').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { file: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'file');
			const result = await loader.processItem(item, 0);

			expect(result).toBeInstanceOf(Array);
		});
	});

	describe('binary data with ID', () => {
		it('should handle binary data with ID', async () => {
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'textLoader';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				id: 'binary-123',
				mimeType: 'text/plain',
				data: Buffer.from('test content').toString(BINARY_ENCODING),
			};

			const mockStream = Buffer.from('test content');
			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);
			mockContext.helpers.getBinaryStream.mockResolvedValue(Readable.from(mockStream));
			mockContext.helpers.binaryToBuffer.mockResolvedValue(mockStream);

			const item: INodeExecutionData = {
				json: {},
				binary: { file: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'file');
			const result = await loader.processItem(item, 0);

			expect(result).toBeInstanceOf(Array);
			expect(mockContext.helpers.getBinaryStream).toHaveBeenCalledWith('binary-123');
			expect(mockContext.helpers.binaryToBuffer).toHaveBeenCalled();
		});
	});

	describe('metadata handling', () => {
		it('should add custom metadata to documents', async () => {
			const customMetadata = { source: 'test', type: 'document' };
			getMetadataFiltersValues.mockReturnValue(customMetadata);

			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'textLoader';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'text/plain',
				data: Buffer.from('test').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { file: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'file');
			const result = await loader.processItem(item, 0);

			expect(result.length).toBeGreaterThan(0);
			expect(result[0].metadata).toMatchObject(customMetadata);
		});
	});

	describe('text splitter integration', () => {
		it('should use text splitter when provided', async () => {
			const mockDocuments: Document[] = [
				{ pageContent: 'split 1', metadata: {} },
				{ pageContent: 'split 2', metadata: {} },
			];

			const mockSplitter = {
				splitDocuments: vi.fn().mockResolvedValue(mockDocuments),
			} as unknown as TextSplitter;

			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'textLoader';
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'text/plain',
				data: Buffer.from('test content').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { file: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, '', 'file', mockSplitter);
			await loader.processItem(item, 0);

			expect(mockSplitter.splitDocuments).toHaveBeenCalled();
		});
	});

	describe('options prefix', () => {
		it('should use options prefix for loader parameters', async () => {
			const prefix = 'options.';
			mockContext.getNodeParameter.mockImplementation((param: string) => {
				if (param === 'binaryMode') return 'singleFile';
				if (param === 'loader') return 'pdfLoader';
				if (param === `${prefix}splitPages`) return true;
				return undefined;
			});

			const mockBinaryData: IBinaryData = {
				mimeType: 'application/pdf',
				data: Buffer.from('fake pdf').toString(BINARY_ENCODING),
			};

			mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

			const item: INodeExecutionData = {
				json: {},
				binary: { pdf: mockBinaryData },
			};

			const loader = new N8nBinaryLoader(mockContext, prefix, 'pdf');
			await loader.processItem(item, 0);

			expect(mockContext.getNodeParameter).toHaveBeenCalledWith(`${prefix}splitPages`, 0, false);
		});
	});

	it('should process text file', async () => {
		mockContext.getNodeParameter.mockImplementation((param: string) => {
			if (param === 'binaryMode') return 'singleFile';
			if (param === 'loader') return 'textLoader';
			return undefined;
		});

		const mockBinaryData: IBinaryData = {
			mimeType: 'text/plain',
			data: Buffer.from('test content').toString(BINARY_ENCODING),
		};

		mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

		const item: INodeExecutionData = {
			json: {},
			binary: { file: mockBinaryData },
		};

		const loader = new N8nBinaryLoader(mockContext, '', 'file');
		const result = await loader.processItem(item, 0);

		expect(result).toBeInstanceOf(Array);
	});

	it('should process JSON file', async () => {
		mockContext.getNodeParameter.mockImplementation((param: string) => {
			if (param === 'binaryMode') return 'singleFile';
			if (param === 'loader') return 'jsonLoader';
			if (param === 'pointers') return '';
			return undefined;
		});

		const mockBinaryData: IBinaryData = {
			mimeType: 'application/json',
			data: Buffer.from(JSON.stringify({ test: 'content' })).toString(BINARY_ENCODING),
		};

		mockContext.helpers.assertBinaryData.mockReturnValue(mockBinaryData);

		const item: INodeExecutionData = {
			json: {},
			binary: { file: mockBinaryData },
		};

		const loader = new N8nBinaryLoader(mockContext, '', 'file');
		const result = await loader.processItem(item, 0);

		expect(result).toBeInstanceOf(Array);
	});
});

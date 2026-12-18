import { Blob as NodeBlob } from 'node:buffer';
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// Use Node's native Blob in jsdom so fake-indexeddb's structuredClone preserves Blob bytes
globalThis.Blob = NodeBlob as unknown as typeof Blob;

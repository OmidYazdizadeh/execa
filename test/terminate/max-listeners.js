import assert from 'node:assert/strict';
import {PassThrough} from 'node:stream';
import {setImmediate} from 'node:timers/promises';
import test from 'node:test';
import {incrementMaxListeners} from '../../lib/utils/max-listeners.js';

const MAX_LISTENERS = 10;
const INCREMENT = 5;

const setup = () => {
	const emitter = new PassThrough();
	emitter.setMaxListeners(MAX_LISTENERS);
	return emitter;
};

test('Restores the maximum listener count on abort', () => {
	const emitter = setup();
	const controller = new AbortController();

	incrementMaxListeners(emitter, INCREMENT, controller.signal);
	assert.equal(emitter.getMaxListeners(), 15);
	controller.abort();
	assert.equal(emitter.getMaxListeners(), MAX_LISTENERS);
	controller.abort();
	assert.equal(emitter.getMaxListeners(), MAX_LISTENERS);
});

for (const unlimited of [0, Infinity]) {
	test(`Leaves the initial unlimited listener count ${unlimited} unchanged`, () => {
		const emitter = setup();
		emitter.setMaxListeners(unlimited);
		const controller = new AbortController();

		incrementMaxListeners(emitter, INCREMENT, controller.signal);
		assert.equal(emitter.getMaxListeners(), unlimited);
		controller.abort();
		assert.equal(emitter.getMaxListeners(), unlimited);
	});

	test(`Leaves a listener count changed to ${unlimited} unchanged on abort`, async () => {
		const emitter = setup();
		const controller = new AbortController();

		incrementMaxListeners(emitter, INCREMENT, controller.signal);
		emitter.setMaxListeners(unlimited);
		controller.abort();
		await setImmediate();
		assert.equal(emitter.getMaxListeners(), unlimited);
	});
}

for (const changed of [2, 5, 8, 20]) {
	test(`Preserves an externally changed finite listener count of ${changed} on abort`, async () => {
		const emitter = setup();
		const controller = new AbortController();

		incrementMaxListeners(emitter, INCREMENT, controller.signal);
		emitter.setMaxListeners(changed);
		controller.abort();
		await setImmediate();
		assert.equal(emitter.getMaxListeners(), changed);
	});
}

test('Restores multiple outstanding increments independently', () => {
	const emitter = setup();
	const firstController = new AbortController();
	const secondController = new AbortController();

	incrementMaxListeners(emitter, INCREMENT, firstController.signal);
	incrementMaxListeners(emitter, 2, secondController.signal);
	assert.equal(emitter.getMaxListeners(), 17);
	firstController.abort();
	assert.equal(emitter.getMaxListeners(), 12);
	secondController.abort();
	assert.equal(emitter.getMaxListeners(), MAX_LISTENERS);
});

test('Preserves an external override across multiple aborts', async () => {
	const emitter = setup();
	const firstController = new AbortController();
	const secondController = new AbortController();

	incrementMaxListeners(emitter, INCREMENT, firstController.signal);
	incrementMaxListeners(emitter, 2, secondController.signal);
	emitter.setMaxListeners(4);
	secondController.abort();
	assert.equal(emitter.getMaxListeners(), 4);
	firstController.abort();
	await setImmediate();
	assert.equal(emitter.getMaxListeners(), 4);
});

test('Restores overlapping increments in reverse order', () => {
	const emitter = setup();
	const firstController = new AbortController();
	const secondController = new AbortController();

	incrementMaxListeners(emitter, INCREMENT, firstController.signal);
	incrementMaxListeners(emitter, 2, secondController.signal);
	secondController.abort();
	assert.equal(emitter.getMaxListeners(), 15);
	firstController.abort();
	assert.equal(emitter.getMaxListeners(), MAX_LISTENERS);
});

test('A new reservation uses the externally set limit and ignores stale cleanup', () => {
	const emitter = setup();
	const staleController = new AbortController();
	const currentController = new AbortController();

	incrementMaxListeners(emitter, INCREMENT, staleController.signal);
	emitter.setMaxListeners(3);
	incrementMaxListeners(emitter, 2, currentController.signal);
	assert.equal(emitter.getMaxListeners(), 5);
	staleController.abort();
	assert.equal(emitter.getMaxListeners(), 5);
	currentController.abort();
	assert.equal(emitter.getMaxListeners(), 3);
});

test('New unlimited configuration invalidates pending reservations even if subsequently changed back', () => {
	const emitter = setup();
	const staleController = new AbortController();
	const unlimitedController = new AbortController();

	incrementMaxListeners(emitter, INCREMENT, staleController.signal);
	emitter.setMaxListeners(0);
	incrementMaxListeners(emitter, 2, unlimitedController.signal);
	emitter.setMaxListeners(15);
	staleController.abort();
	unlimitedController.abort();
	assert.equal(emitter.getMaxListeners(), 15);
});

test('Tracks independent emitters separately', () => {
	const firstEmitter = setup();
	const secondEmitter = setup();
	const firstController = new AbortController();
	const secondController = new AbortController();

	incrementMaxListeners(firstEmitter, INCREMENT, firstController.signal);
	incrementMaxListeners(secondEmitter, 2, secondController.signal);
	firstEmitter.setMaxListeners(3);
	firstController.abort();
	assert.equal(firstEmitter.getMaxListeners(), 3);
	assert.equal(secondEmitter.getMaxListeners(), 12);
	secondController.abort();
	assert.equal(secondEmitter.getMaxListeners(), MAX_LISTENERS);
});

test('Releases a reservation for an already-aborted signal', async () => {
	const emitter = setup();
	const signal = AbortSignal.abort();

	incrementMaxListeners(emitter, INCREMENT, signal);
	await setImmediate();
	assert.equal(emitter.getMaxListeners(), MAX_LISTENERS);
});

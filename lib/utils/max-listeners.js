import {addAbortListener} from 'node:events';

const listenerLimits = new WeakMap();

// Temporarily increase the maximum number of listeners on an eventEmitter
export const incrementMaxListeners = (eventEmitter, maxListenersIncrement, signal) => {
	const maxListeners = eventEmitter.getMaxListeners();
	if (maxListeners === 0 || maxListeners === Infinity) {
		listenerLimits.delete(eventEmitter);
		return;
	}

	// A different limit means the previous reservations no longer own it.
	const previous = listenerLimits.get(eventEmitter);
	const state = previous?.maxListeners === maxListeners ? previous : {maxListeners, pending: 0};
	state.maxListeners += maxListenersIncrement;
	state.pending++;
	eventEmitter.setMaxListeners(state.maxListeners);
	listenerLimits.set(eventEmitter, state);

	addAbortListener(signal, () => {
		if (listenerLimits.get(eventEmitter) !== state) {
			return;
		}

		if (eventEmitter.getMaxListeners() !== state.maxListeners) {
			listenerLimits.delete(eventEmitter);
			return;
		}

		state.maxListeners -= maxListenersIncrement;
		state.pending--;
		eventEmitter.setMaxListeners(state.maxListeners);
		if (state.pending === 0) {
			listenerLimits.delete(eventEmitter);
		}
	});
};

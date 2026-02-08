function createHookRegistry(options = {}) {
  const { onError } = options;
  const hooks = [];

  function addHook(fn) {
    hooks.push(fn);
  }

  function emit(event) {
    for (const hook of hooks) {
      try {
        hook(event);
      } catch (err) {
        if (onError) onError(err, event);
        // isolate hook errors
      }
    }
  }

  return {
    addHook,
    emit,
    hooks,
  };
}

module.exports = {
  createHookRegistry,
};

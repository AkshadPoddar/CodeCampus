// Windows child.kill('SIGTERM') terminates Node forcibly. Exercise the same
// registered signal handler through IPC during local Windows verification.
process.once('message', (message) => {
  if (message === 'shutdown') {
    process.disconnect();
    process.emit('SIGTERM');
  }
});

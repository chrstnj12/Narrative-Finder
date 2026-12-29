// COOKING NEWS
// Tells the app to start cooking, then passes on the news as it comes in.
// Returns a function that stops the cook.

export function startCook({ onFound, onDone, onProblem }) {
  const stop = new AbortController();

  const handle = (news) => {
    if (news.type === 'found') onFound(news.narrative);
    if (news.type === 'done') onDone(news.results);
    if (news.type === 'problem') onProblem(news.message);
    return news.type !== 'found'; // true when this was the last news
  };

  async function listen() {
    const answer = await fetch('/cook', { method: 'POST', signal: stop.signal });
    if (!answer.ok) throw new Error(`The app answered ${answer.status}`);
    const reader = answer.body.pipeThrough(new TextDecoderStream()).getReader();
    let waiting = '';
    for (;;) {
      const { value, done } = await reader.read();
      if (done) throw new Error('The news stopped before the end');
      waiting += value;
      const lines = waiting.split('\n');
      waiting = lines.pop(); // the last piece may not be complete yet
      for (const line of lines) {
        if (stop.signal.aborted) return;
        if (line && handle(JSON.parse(line))) return;
      }
    }
  }

  listen().catch((error) => {
    if (stop.signal.aborted) return;
    console.error('Cooking stopped:', error);
    onProblem('Lost contact with the app. Check that it is running, then cook again.');
  });

  return () => stop.abort();
}

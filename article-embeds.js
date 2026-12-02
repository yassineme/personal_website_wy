(() => {
  'use strict';
  let sdk;
  function loadSDK() {
    if (window.twttr?.widgets?.createTweet) return Promise.resolve(window.twttr);
    if (sdk) return sdk;
    sdk = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      const fail = () => { clearTimeout(timeout); script.remove(); sdk = null; reject(new Error('X is unavailable')); };
      const timeout = setTimeout(fail, 15000);
      script.src = 'https://platform.twitter.com/widgets.js';
      script.async = true;
      script.onload = () => {
        if (!window.twttr?.widgets?.createTweet) return fail();
        clearTimeout(timeout);
        resolve(window.twttr);
      };
      script.onerror = fail;
      document.head.append(script);
    });
    return sdk;
  }
  document.querySelectorAll('[data-x-post]').forEach(card => {
    const button = card.querySelector('[data-load-x]');
    const status = card.querySelector('[role="status"]');
    const output = card.querySelector('[data-x-output]');
    const fallback = card.querySelector('[data-x-fallback]');
    if (!button || !status || !output || !fallback || !/^\d+$/.test(card.dataset.xPost)) return;
    let loaded = false;
    button.hidden = false;
    button.addEventListener('click', async () => {
      if (loaded) {
        output.replaceChildren();
        fallback.hidden = false;
        status.textContent = 'Embedded post hidden. Reload the page to stop further X requests.';
        button.hidden = true;
        return;
      }
      button.disabled = true;
      status.textContent = 'Loading post from X…';
      output.replaceChildren();
      try {
        const twitter = await loadSDK();
        let timer;
        let widget;
        try {
          widget = await Promise.race([
            twitter.widgets.createTweet(card.dataset.xPost, output, {
              theme: 'dark', dnt: true, conversation: 'none', align: 'center', width: 550
            }),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('Post timeout')), 15000); })
          ]);
        } finally { clearTimeout(timer); }
        if (!widget) throw new Error('Post unavailable');
        status.textContent = 'Post loaded from X.';
        fallback.hidden = true;
        // Keep focus on the original control after loading.
        button.textContent = 'Hide embedded post';
        button.disabled = false;
        loaded = true;
      } catch {
        output.replaceChildren();
        status.textContent = 'X could not load this post. Read the summary or open the original link.';
        button.disabled = false;
        button.textContent = 'Retry loading from X';
      }
    });
  });
})();

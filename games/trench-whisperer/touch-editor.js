// Keep system keyboard input inside a real, user-focused form on touch screens.
// Unity owns the draft and decides whether a submission has been accepted.
(() => {
  const shell = document.getElementById('shell');
  const form = document.getElementById('typing');
  const field = document.getElementById('draft');
  const target = document.getElementById('touch-draft');
  const hide = document.getElementById('hide-draft');
  const sendButton = document.getElementById('send-draft');
  let unity, editing = false, composing = false, maySend = false, allowSoftEnter = true;
  let lastComposition = -Infinity;
  function updateSend() {sendButton.disabled = !maySend || !field.value.trim();}

  function isTouch() {
    return navigator.maxTouchPoints > 0 && (matchMedia('(pointer:coarse)').matches || innerWidth <= 900);
  }
  function send(method, value) {
    unity?.SendMessage('TrenchGameUI', method, value);
  }
  function viewport() {
    const view = window.visualViewport;
    const height = view && view.scale === 1 ? view.height : innerHeight;
    const top = view && view.scale === 1 ? view.offsetTop : 0;
    document.documentElement.style.setProperty('--screen-height', Math.round(height)+'px');
    document.documentElement.style.setProperty('--visual-top', Math.round(top)+'px');
  }
  function close() {
    if (!editing) return;
    editing = false;
    form.hidden = true;
    shell.removeAttribute('data-editing');
    if (document.activeElement === field) field.blur();
    viewport();
  }
  function finishEditing() {
    if (!editing) return;
    const draft = field.value;
    close();
    send('OnBrowserBlur', draft);
  }
  function submit() {
    if (editing && maySend && !composing && performance.now() - lastComposition > 65 && field.value.trim())
      send('OnBrowserSubmit', field.value);
  }
  target.addEventListener('click', () => send('OnBrowserFocus', ''));
  field.addEventListener('compositionstart', () => {composing = true;});
  field.addEventListener('compositionend', () => {composing = false; lastComposition = performance.now();});
  field.addEventListener('input', () => {updateSend(); if (editing) send('OnBrowserDraft', field.value);});
  field.addEventListener('keydown', event => {
    event.stopPropagation();
    if (event.key === 'Escape') {event.preventDefault(); finishEditing(); return;}
    if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229 || composing) return;
    if (event.shiftKey) {allowSoftEnter = false; return;}
    event.preventDefault();
    if (!event.repeat) submit();
  });
  // Some mobile IMEs emit an editing operation with no Enter keydown.
  field.addEventListener('beforeinput', event => {
    if ((event.inputType === 'insertLineBreak' || event.inputType === 'insertParagraph') &&
        !event.isComposing && !composing && allowSoftEnter) {
      event.preventDefault();
      submit();
    }
  });
  field.addEventListener('keyup', event => {if (event.key === 'Enter') allowSoftEnter = true;});
  form.addEventListener('submit', event => {event.preventDefault(); submit();});
  // Tapping Send must keep the field editable when a previous turn is busy.
  sendButton.addEventListener('pointerdown', event => event.preventDefault());
  hide.addEventListener('click', finishEditing);
  form.addEventListener('focusout', () => {
    setTimeout(() => {if (editing && !form.contains(document.activeElement)) finishEditing();},0);
  });
  function setRect(x, y, w, h, enabled) {
    maySend = enabled === undefined || Boolean(enabled);
    updateSend();
    target.hidden = !isTouch() || w <= 0 || h <= 0;
    if (target.hidden) return;
    Object.assign(target.style, {left:(x*100)+'%',top:(y*100)+'%',width:(w*100)+'%',height:(h*100)+'%'});
  }
  window.addEventListener('resize', viewport);
  window.visualViewport?.addEventListener('resize', viewport);
  window.visualViewport?.addEventListener('scroll', viewport);
  window.addEventListener('pageshow', viewport);
  viewport();
  window.TrenchDraftEditor = {
    isTouch, setRect, close,
    attach(player, zh) {
      unity = player;
      if (zh) {
        field.setAttribute('aria-label','你想对奥托说什么');field.placeholder='你想对奥托说什么';
        target.setAttribute('aria-label','编辑回复');hide.setAttribute('aria-label','收起键盘');
        hide.textContent='收起'; document.getElementById('send-draft').textContent='发送';
      }
    },
    open(value) {
      if (!editing) {
        field.value = value || '';
        allowSoftEnter = true;
        updateSend();
        composing = false;
        editing = true;
        form.hidden = false;
        shell.setAttribute('data-editing','');
      }
      // Called synchronously from the tap surface, including on iOS Safari.
      field.focus({preventScroll:true});
    }
  };
})();

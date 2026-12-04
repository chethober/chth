import { timePickerHtml } from '../chth-kit/ui.js';

// The Telegram reminder card in the profile tab. The card itself (title, switch, the "link
// Telegram" button) is the CHTH kit's, rendered by GET /api/profile/notifications in the visitor's
// language. The switch is kept at CHTH ID; this only loads the card and relays changes.
// Notifications are strictly opt-in: signing in never turns them on.

export function renderNotifyCard(): string {
  return `
      <div id="notify-card" class="hidden card-glass p-4 space-y-3" aria-live="polite">
        <div id="notify-card-body"></div>
      </div>`;
}

export function renderNotifyScript(): string {
  return String.raw`
    var notifyBusy = false;
    function paintNotifyCard(data) {
      var card = document.getElementById('notify-card');
      var body = document.getElementById('notify-card-body');
      if (!card || !body) return;
      if (!data || !data.available && !data.html) { card.classList.add('hidden'); return; }
      body.innerHTML = data.html;
      if (data.linked && data.enabled) {
        var row = document.createElement('label');
        row.className = 'flex items-center justify-between gap-3 mt-3 text-xs text-zinc-300';
        row.innerHTML = '<span>ساعت یادآور (وقت تهران)</span>${timePickerHtml('fa', { name: 'notify-time', id: 'notify-time', className: 'font-mono', label: 'Time' })}';
        body.appendChild(row);
        var notifyTime = row.querySelector('input');
        if (notifyTime) notifyTime.value = data.time || '20:00';
      }
      card.classList.remove('hidden');
      var form = body.querySelector('[data-auth-notify]');
      if (form) form.addEventListener('submit', function (e) { e.preventDefault(); });
      var toggle = body.querySelector('[data-auth-notify] input[type="checkbox"]');
      if (toggle) toggle.addEventListener('change', function () { saveNotify({ enabled: toggle.checked }, toggle); });
      var time = document.getElementById('notify-time');
      if (time) time.addEventListener('change', function () { if (time.value) saveNotify({ time: time.value }, null); });
    }
    async function loadNotifyCard() {
      if (!navigator.onLine) return;
      try {
        var res = await fetch('/api/profile/notifications', { credentials: 'same-origin' });
        if (!res.ok) return paintNotifyCard(null);
        paintNotifyCard(await res.json());
      } catch (e) { paintNotifyCard(null); }
    }
    async function saveNotify(change, toggle) {
      if (notifyBusy) return;
      notifyBusy = true;
      try {
        var res = await fetch('/api/profile/notifications', {
          method: 'PUT', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change)
        });
        var data = await res.json().catch(function () { return {}; });
        if (res.ok) {
          paintNotifyCard(data);
          var row = document.querySelector('#notify-card .chth-auth__row');
          var message = row && (change.enabled === false ? row.getAttribute('data-toast-off') : row.getAttribute('data-toast-on'));
          if (change.enabled !== undefined && message && typeof showToast === 'function') showToast(message);
        } else {
          if (toggle) toggle.checked = !toggle.checked;
          if (res.status === 409) loadNotifyCard();
        }
      } catch (e) {
        if (toggle) toggle.checked = !toggle.checked;
      } finally { notifyBusy = false; }
    }
  `;
}

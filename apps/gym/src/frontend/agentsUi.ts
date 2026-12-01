// "Connect an agent" card in the profile tab: create, copy and revoke the grants that let a
// person's own AI agent use the gym through the MCP endpoint (see src/mcp). A token is shown once,
// right after it is created, with a config snippet ready to paste. Texts from the server (grant
// names) are only ever set as text, never as HTML.

export function renderAgentsCard(): string {
  return `
      <div id="agents-card" class="hidden card-glass p-4 sm:p-5 space-y-3.5">
        <div class="flex items-center gap-2.5">
          <div class="icon-box icon-box-emerald w-8 h-8 shrink-0">
            <i data-lucide="bot" class="w-4 h-4"></i>
          </div>
          <h3 class="text-xs sm:text-sm font-bold text-white">اتصال دستیار هوشمند</h3>
        </div>
        <p class="text-12 text-zinc-400 leading-relaxed">به دستیار هوشمند خودت (Cursor، Claude یا هر ابزار سازگار با MCP) اجازه بده تمرین‌ها، برنامه و تنظیمات تو را بخواند و ثبت کند. هر دسترسی جداگانه ساخته می‌شود و هر زمان قابل لغو است.</p>

        <div>
          <label for="agents-endpoint" class="chth-field__label">نشانی MCP</label>
          <div class="flex items-center gap-2">
            <input id="agents-endpoint" type="text" readonly dir="ltr" class="chth-input font-mono text-xs flex-1 min-w-0">
            <button type="button" onclick="agentsCopy('agents-endpoint')" class="chth-btn chth-btn--sm shrink-0"><i data-lucide="copy" class="w-3.5 h-3.5"></i><span>کپی</span></button>
          </div>
        </div>

        <form id="agents-form" class="grid grid-cols-1 sm:grid-cols-3 gap-2.5" onsubmit="agentsCreate(event)">
          <div class="sm:col-span-3">
            <label for="agents-name" class="chth-field__label">نام دستیار</label>
            <input id="agents-name" type="text" maxlength="60" class="chth-input" placeholder="مثلاً Cursor روی لپ‌تاپ">
          </div>
          <div>
            <label for="agents-access" class="chth-field__label">سطح دسترسی</label>
            <select id="agents-access" class="chth-select cursor-pointer">
              <option value="write">خواندن و نوشتن</option>
              <option value="read">فقط خواندن</option>
            </select>
          </div>
          <div>
            <label for="agents-expiry" class="chth-field__label">انقضا</label>
            <select id="agents-expiry" class="chth-select cursor-pointer">
              <option value="90">۹۰ روز</option>
              <option value="30">۳۰ روز</option>
              <option value="365">یک سال</option>
              <option value="">بدون انقضا</option>
            </select>
          </div>
          <div class="flex items-end">
            <button type="submit" id="agents-create" class="chth-btn chth-btn--primary w-full justify-center"><i data-lucide="plus" class="w-4 h-4"></i><span>ساخت دسترسی</span></button>
          </div>
        </form>

        <div id="agents-new" class="hidden space-y-2.5 rounded-xl border border-amber-500/40 p-3" aria-live="polite">
          <p class="text-12 text-amber-300 font-semibold">این کلید فقط همین یک‌بار نمایش داده می‌شود. همین حالا آن را در تنظیمات دستیارت بگذار.</p>
          <div class="flex items-center gap-2">
            <input id="agents-token" type="text" readonly dir="ltr" class="chth-input font-mono text-xs flex-1 min-w-0">
            <button type="button" onclick="agentsCopy('agents-token')" class="chth-btn chth-btn--sm shrink-0"><i data-lucide="copy" class="w-3.5 h-3.5"></i><span>کپی</span></button>
          </div>
          <div>
            <div class="flex items-center justify-between mb-1">
              <span class="chth-field__label">پیکربندی آماده برای Cursor و Claude Desktop</span>
              <button type="button" onclick="agentsCopy('agents-config')" class="link-btn"><i data-lucide="copy" class="w-3.5 h-3.5"></i><span>کپی</span></button>
            </div>
            <textarea id="agents-config" readonly dir="ltr" rows="9" class="chth-input font-mono text-11 w-full"></textarea>
          </div>
        </div>

        <div id="agents-list" class="space-y-2"></div>
      </div>`;
}

export function renderAgentsScript(): string {
  return String.raw`
    var agentsEndpoint = '';
    var agentsLoaded = false;

    function agentsEl(tag, cls, text) {
      var el = document.createElement(tag);
      if (cls) el.className = cls;
      if (text !== undefined) el.textContent = text;
      return el;
    }

    function agentsConfigFor(token) {
      return JSON.stringify({ mcpServers: { 'chth-gym': { url: agentsEndpoint, headers: { Authorization: 'Bearer ' + token } } } }, null, 2);
    }

    function agentsCopy(id) {
      var el = document.getElementById(id);
      if (!el) return;
      var done = function () { if (typeof showToast === 'function') showToast('کپی شد'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(el.value).then(done, function () { el.select(); });
      else { el.select(); document.execCommand('copy'); done(); }
    }

    function agentsDate(iso) {
      try { return new Date(iso).toLocaleDateString(); } catch (e) { return ''; }
    }

    function paintAgents(data) {
      var card = document.getElementById('agents-card');
      if (!card) return;
      agentsEndpoint = data.endpoint;
      document.getElementById('agents-endpoint').value = data.endpoint;
      var list = document.getElementById('agents-list');
      list.textContent = '';
      data.grants.forEach(function (g) {
        if (g.status === 'revoked') return;
        var row = agentsEl('div', 'flex items-center justify-between gap-3 rounded-xl border border-white/10 p-2.5');
        var info = agentsEl('div', 'min-w-0');
        info.appendChild(agentsEl('p', 'text-xs font-bold text-white truncate', g.name));
        var meta = agentsEl('p', 'text-11 text-zinc-400 flex flex-wrap gap-x-2');
        meta.appendChild(agentsEl('span', '', g.access === 'write' ? 'خواندن و نوشتن' : 'فقط خواندن'));
        if (g.status === 'expired') meta.appendChild(agentsEl('span', '', 'منقضی'));
        else if (g.expires_at) { meta.appendChild(agentsEl('span', '', 'اعتبار تا')); meta.appendChild(agentsEl('span', '', agentsDate(g.expires_at))); }
        else meta.appendChild(agentsEl('span', '', 'بدون انقضا'));
        if (g.last_used_at) { meta.appendChild(agentsEl('span', '', 'آخرین استفاده')); meta.appendChild(agentsEl('span', '', agentsDate(g.last_used_at))); }
        else meta.appendChild(agentsEl('span', '', 'هنوز استفاده نشده'));
        info.appendChild(meta);
        info.appendChild(agentsEl('p', 'text-11 text-zinc-500 font-mono', g.token_prefix + '…'));
        var btn = agentsEl('button', 'chth-btn chth-btn--sm shrink-0');
        btn.type = 'button';
        btn.appendChild(agentsEl('span', '', 'لغو دسترسی'));
        var armed = false;
        btn.addEventListener('click', function () {
          if (!armed) { armed = true; btn.firstChild.textContent = 'تأیید لغو؟'; setTimeout(function () { armed = false; btn.firstChild.textContent = 'لغو دسترسی'; }, 4000); return; }
          agentsRevoke(g.id);
        });
        row.appendChild(info);
        row.appendChild(btn);
        list.appendChild(row);
      });
      card.classList.remove('hidden');
      if (window.lucide) lucide.createIcons();
    }

    async function loadAgentsCard() {
      if (!navigator.onLine) return;
      try {
        var res = await fetch('/api/agents/grants', { credentials: 'same-origin' });
        if (!res.ok) return;
        paintAgents(await res.json());
        agentsLoaded = true;
      } catch (e) {}
    }

    async function agentsCreate(event) {
      event.preventDefault();
      var button = document.getElementById('agents-create');
      button.disabled = true;
      try {
        var expiry = document.getElementById('agents-expiry').value;
        var res = await fetch('/api/agents/grants', {
          method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            name: document.getElementById('agents-name').value,
            access: document.getElementById('agents-access').value,
            expires_in_days: expiry ? Number(expiry) : null
          })
        });
        var data = await res.json().catch(function () { return {}; });
        if (!res.ok) {
          if (typeof showToast === 'function') showToast(data.error === 'too_many_grants' ? 'تعداد دسترسی‌های فعال به حداکثر رسیده است؛ یکی را لغو کن' : 'ساخت دسترسی ناموفق بود', 'error');
          return;
        }
        agentsEndpoint = data.endpoint;
        document.getElementById('agents-token').value = data.token;
        document.getElementById('agents-config').value = agentsConfigFor(data.token);
        document.getElementById('agents-new').classList.remove('hidden');
        document.getElementById('agents-name').value = '';
        await loadAgentsCard();
      } catch (e) {
        if (typeof showToast === 'function') showToast('ساخت دسترسی ناموفق بود', 'error');
      } finally { button.disabled = false; }
    }

    async function agentsRevoke(id) {
      try {
        var res = await fetch('/api/agents/grants/' + encodeURIComponent(id), { method: 'DELETE', credentials: 'same-origin' });
        if (res.ok) {
          document.getElementById('agents-new').classList.add('hidden');
          document.getElementById('agents-token').value = '';
          document.getElementById('agents-config').value = '';
          if (typeof showToast === 'function') showToast('دسترسی لغو شد');
        }
      } catch (e) {}
      loadAgentsCard();
    }
  `;
}

(function (global) {
  'use strict';

  const DEMO_STORAGE_KEY = 'neurocall_demo_requests_v1';

  function getLocalDateIso(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    })[ch]);
  }

  function validateDemoPayload(payload) {
    if (!payload.fullName || payload.fullName.trim().length < 2) {
      return 'Please enter your full name.';
    }
    if (!payload.workEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.workEmail.trim())) {
      return 'Please enter a valid work email address.';
    }
    if (!payload.companyName || payload.companyName.trim().length < 2) {
      return 'Please enter your company name.';
    }
    if (!payload.jobRole || payload.jobRole.trim().length < 2) {
      return 'Please enter your job role.';
    }
    if (!payload.preferredDate) {
      return 'Please select a preferred demo date.';
    }
    return null;
  }

  function saveDemoRequest(payload) {
    try {
      const existing = JSON.parse(global.localStorage.getItem(DEMO_STORAGE_KEY) || '[]');
      existing.unshift(payload);
      global.localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(existing.slice(0, 20)));
    } catch (_e) {}
  }

  function initDemoPage() {
    const form = document.getElementById('neurocall-demo-form');
    const formCard = document.getElementById('demo-form-card');
    const confirmCard = document.getElementById('demo-confirmation');
    const errorEl = document.getElementById('demo-form-error');
    const dateInput = document.getElementById('demo-date');
    const anotherBtn = document.getElementById('btn-another-request');

    if (!form || !dateInput) return;

    const todayIso = getLocalDateIso(0);
    dateInput.min = todayIso;
    if (!dateInput.value) {
      dateInput.value = getLocalDateIso(1);
    }

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      errorEl.classList.add('hidden');
      errorEl.textContent = '';

      const payload = {
        refId: 'NC-' + Math.random().toString(36).slice(2, 8).toUpperCase(),
        fullName: document.getElementById('demo-name').value.trim(),
        workEmail: document.getElementById('demo-email').value.trim(),
        companyName: document.getElementById('demo-company').value.trim(),
        jobRole: document.getElementById('demo-role').value.trim(),
        preferredDate: dateInput.value,
        challenges: document.getElementById('demo-challenges').value.trim(),
        submittedAt: new Date().toISOString()
      };

      const err = validateDemoPayload(payload);
      if (err) {
        errorEl.textContent = err;
        errorEl.classList.remove('hidden');
        return;
      }

      saveDemoRequest(payload);

      document.getElementById('confirm-ref-id').textContent = payload.refId;
      document.getElementById('confirm-summary').innerHTML = `
        <div><span>Name</span><strong>${escapeHtml(payload.fullName)}</strong></div>
        <div><span>Work Email</span><strong>${escapeHtml(payload.workEmail)}</strong></div>
        <div><span>Company</span><strong>${escapeHtml(payload.companyName)}</strong></div>
        <div><span>Job Role</span><strong>${escapeHtml(payload.jobRole)}</strong></div>
        <div><span>Preferred Date</span><strong>${escapeHtml(payload.preferredDate)}</strong></div>
        ${payload.challenges ? `<div><span>Challenges</span><strong>${escapeHtml(payload.challenges)}</strong></div>` : ''}
      `;

      formCard.classList.add('hidden');
      confirmCard.classList.remove('hidden');
    });

    if (anotherBtn) {
      anotherBtn.addEventListener('click', () => {
        form.reset();
        dateInput.value = getLocalDateIso(1);
        errorEl.classList.add('hidden');
        confirmCard.classList.add('hidden');
        formCard.classList.remove('hidden');
      });
    }
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initDemoPage);
    } else {
      initDemoPage();
    }
  }

  global.NeuroCallDemo = {
    validateDemoPayload,
    getLocalDateIso
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = global.NeuroCallDemo;
  }
})(typeof window !== 'undefined' ? window : globalThis);

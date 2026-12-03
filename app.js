(() => {
  'use strict';

  const CONFIG = Object.freeze({
    businessName: 'Veterhouse | Clínica Veterinaria',
    whatsappNumber: '51952109397',
    phoneDisplay: '+51 952 109 397',
    email: 'veterhouseveterinaria@gmail.com',
    address: 'Nicolás Rebaza #760, Urb. Las Quintanas, Trujillo 13001, Perú',
    timeZone: 'America/Lima',
    cooldownMs: 3000,
    services: Object.freeze([
      'Consultas y chequeos preventivos',
      'Vacunación con cartilla propia',
      'Esterilización y campañas quirúrgicas',
      'Cirugías especializadas y obstetricia',
      'Internamiento veterinario',
      'Emergencias y casos críticos'
    ]),
    links: Object.freeze({
      whatsapp: 'https://wa.me/51952109397',
      instagram: 'https://www.instagram.com/veterhouse.vet/',
      facebook: 'https://www.facebook.com/veterhouse.vet/',
      tiktok: 'https://www.tiktok.com/@veterhouse.vet',
      maps: 'https://www.google.com/maps/place/Veterinaria+VETERHOUSE/@-8.1006334,-79.0278412,17z/data=!3m1!4b1!4m6!3m5!1s0x91ad3de753cd8597:0x7d3decd60d879c27!8m2!3d-8.1006334!4d-79.0278412!16s%2Fg%2F11gr62hqng'
    })
  });

  const form = document.getElementById('booking-form');
  const hpInput = document.getElementById('hp-website');
  const tutorInput = document.getElementById('tutor-name');
  const petInput = document.getElementById('pet-name');
  const serviceSelect = document.getElementById('service-select');
  const dateInput = document.getElementById('preferred-date');
  const dateHint = document.getElementById('date-hint');
  const notesInput = document.getElementById('booking-notes');
  const formError = document.getElementById('form-error');
  const submitBtn = document.getElementById('submit-booking');
  const submitBtnLabel = document.getElementById('submit-booking-label');
  const copyPreviewBtn = document.getElementById('copy-preview-btn');
  const previewEl = document.getElementById('message-preview');
  const toastEl = document.getElementById('app-toast');
  const statusBadge = document.getElementById('clinic-status');
  const statusText = document.getElementById('clinic-status-text');

  let lastSubmitAt = 0;
  let toastTimer = null;
  let cooldownTimer = null;

  function cleanText(value, maxLen) {
    return String(value || '')
      .replace(/[\r\n\t]+/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim()
      .slice(0, maxLen);
  }

  function showToast(message) {
    if (!toastEl) return;
    window.clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.hidden = false;
    toastTimer = window.setTimeout(() => {
      toastEl.hidden = true;
    }, 3200);
  }

  async function copyToClipboard(text, successMessage) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast(successMessage);
        return;
      }
    } catch (_) {
    }

    const helper = document.createElement('textarea');
    helper.value = text;
    helper.setAttribute('readonly', '');
    helper.className = 'hp-field';
    document.body.appendChild(helper);
    helper.select();
    try {
      document.execCommand('copy');
      showToast(successMessage);
    } catch (_) {
      showToast('No se pudo copiar automáticamente.');
    } finally {
      document.body.removeChild(helper);
    }
  }

  function getLimaParts(now) {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: CONFIG.timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
    const parts = {};
    for (const part of formatter.formatToParts(now)) {
      parts[part.type] = part.value;
    }
    return {
      isoDate: `${parts.year}-${parts.month}-${parts.day}`,
      weekday: parts.weekday,
      minutes: Number(parts.hour) * 60 + Number(parts.minute)
    };
  }

  function addDaysIso(isoDate, days) {
    const [y, m, d] = isoDate.split('-').map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d + days));
    const yy = utc.getUTCFullYear();
    const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(utc.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function isSundayIso(isoDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
    const [y, m, d] = isoDate.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d)).getUTCDay() === 0;
  }

  function formatReadableDate(isoDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return 'fecha por confirmar';
    const [y, m, d] = isoDate.split('-').map(Number);
    const utc = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
    return new Intl.DateTimeFormat('es-PE', {
      timeZone: 'UTC',
      weekday: 'long',
      day: 'numeric',
      month: 'long'
    }).format(utc);
  }

  function updateClinicStatus() {
    if (!statusBadge || !statusText) return;
    try {
      const { weekday, minutes } = getLimaParts(new Date());
      statusBadge.classList.remove('is-open', 'is-closed');

      if (weekday === 'Sun') {
        statusBadge.classList.add('is-closed');
        statusText.textContent = 'Cerrado hoy (domingo) · Lun 9:00 a. m.';
        return;
      }

      if (minutes >= 540 && minutes < 810) {
        statusBadge.classList.add('is-open');
        statusText.textContent = 'Abierto ahora · hasta 1:30 p. m.';
      } else if (minutes >= 810 && minutes < 870) {
        statusBadge.classList.add('is-closed');
        statusText.textContent = 'En refrigerio · reabre 2:30 p. m.';
      } else if (minutes >= 870 && minutes < 1110) {
        statusBadge.classList.add('is-open');
        statusText.textContent = 'Abierto ahora · hasta 6:30 p. m.';
      } else {
        statusBadge.classList.add('is-closed');
        statusText.textContent = 'Cerrado ahora · Lun–Sáb 9:00 a. m.';
      }
    } catch (_) {
      statusText.textContent = 'Lun–Sáb · 9:00 a. m. – 6:30 p. m.';
    }
  }

  function getCheckedValue(name, fallback) {
    const selected = form ? form.querySelector(`input[name="${name}"]:checked`) : null;
    return selected ? selected.value : fallback;
  }

  function buildWhatsAppMessage() {
    const tutor = cleanText(tutorInput ? tutorInput.value : '', 60);
    const pet = cleanText(petInput ? petInput.value : '', 50);
    const species = cleanText(getCheckedValue('species', 'Perro'), 20);
    const service = serviceSelect && CONFIG.services.includes(serviceSelect.value)
      ? serviceSelect.value
      : CONFIG.services[0];
    const isoDate = dateInput ? dateInput.value : '';
    const shift = cleanText(getCheckedValue('shift', 'Mañana (9:00 a. m. – 1:30 p. m.)'), 40);
    const notes = cleanText(notesInput ? notesInput.value : '', 240);

    const greeting = tutor
      ? `Hola Veterhouse, soy ${tutor}.`
      : 'Hola Veterhouse, quisiera agendar una cita.';
    const petLabel = pet
      ? `${pet} (${species})`
      : `mi mascota (${species})`;
    const dateLabel = isoDate ? formatReadableDate(isoDate) : 'fecha por coordinar';

    const lines = [
      greeting,
      `Quisiera agendar: ${service}.`,
      `Mascota: ${petLabel}.`,
      `Fecha y turno: ${dateLabel} — ${shift}.`
    ];

    if (notes) {
      lines.push(`Motivo: ${notes}.`);
    }

    return lines.join('\n');
  }

  function updateDateFeedback() {
    if (!dateInput || !dateHint) return false;
    const isSun = isSundayIso(dateInput.value);
    dateHint.classList.toggle('is-warning', isSun);
    dateHint.textContent = isSun
      ? 'Los domingos permanecemos cerrados. Por favor elige un día de lunes a sábado.'
      : 'Atendemos de lunes a sábado (domingos cerrado).';
    return !isSun;
  }

  function updatePreview() {
    if (!previewEl) return;
    updateDateFeedback();
    previewEl.textContent = buildWhatsAppMessage();
  }

  function setFormError(message) {
    if (!formError) return;
    if (!message) {
      formError.textContent = '';
      formError.hidden = true;
      return;
    }
    formError.textContent = message;
    formError.hidden = false;
  }

  function initDefaultDate() {
    if (!dateInput) return;
    try {
      const todayIso = getLimaParts(new Date()).isoDate;
      dateInput.min = todayIso;
      dateInput.value = isSundayIso(todayIso) ? addDaysIso(todayIso, 1) : todayIso;
    } catch (_) {
    }
  }

  function handleBookingSubmit(event) {
    event.preventDefault();
    setFormError('');

    if (hpInput && hpInput.value.trim() !== '') {
      return;
    }

    const now = Date.now();
    if (now - lastSubmitAt < CONFIG.cooldownMs) {
      showToast('Espera un momento antes de volver a enviar.');
      return;
    }

    const tutor = cleanText(tutorInput ? tutorInput.value : '', 60);
    const pet = cleanText(petInput ? petInput.value : '', 50);
    const isoDate = dateInput ? dateInput.value : '';

    if (tutor.length < 2) {
      setFormError('Por favor ingresa tu nombre para personalizar tu solicitud.');
      if (tutorInput) tutorInput.focus();
      return;
    }

    if (pet.length < 1) {
      setFormError('Por favor indica el nombre de tu mascota.');
      if (petInput) petInput.focus();
      return;
    }

    if (!isoDate) {
      setFormError('Selecciona una fecha preferida de lunes a sábado.');
      if (dateInput) dateInput.focus();
      return;
    }

    if (isSundayIso(isoDate)) {
      setFormError('Los domingos la clínica está cerrada. Elige una fecha entre lunes y sábado.');
      if (dateInput) dateInput.focus();
      return;
    }

    const message = buildWhatsAppMessage();
    const targetUrl = `${CONFIG.links.whatsapp}?text=${encodeURIComponent(message)}`;
    if (!targetUrl.startsWith('https://wa.me/51952109397?text=')) {
      setFormError('No se pudo validar el enlace de WhatsApp.');
      return;
    }

    lastSubmitAt = now;
    if (submitBtn && submitBtnLabel) {
      submitBtn.disabled = true;
      submitBtnLabel.textContent = 'Abriendo WhatsApp…';
      window.clearTimeout(cooldownTimer);
      cooldownTimer = window.setTimeout(() => {
        submitBtn.disabled = false;
        submitBtnLabel.textContent = 'Enviar solicitud por WhatsApp';
      }, CONFIG.cooldownMs);
    }

    const popup = window.open(targetUrl, '_blank', 'noopener,noreferrer');
    if (!popup) {
      window.location.assign(targetUrl);
    }
    showToast('Solicitud lista en WhatsApp (+51 952 109 397).');
  }

  function initServiceButtons() {
    const buttons = document.querySelectorAll('[data-select-service]');
    const schedulerSection = document.getElementById('agendar');
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const chosen = btn.getAttribute('data-select-service');
        if (serviceSelect && chosen && CONFIG.services.includes(chosen)) {
          serviceSelect.value = chosen;
          updatePreview();
          setFormError('');
        }
        if (schedulerSection) {
          schedulerSection.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'start'
          });
        }
        if (tutorInput) {
          tutorInput.focus({ preventScroll: true });
        }
        showToast(`Servicio seleccionado: ${chosen}`);
      });
    });
  }

  function initCopyButtons() {
    const buttons = document.querySelectorAll('[data-copy-type]');
    buttons.forEach((btn) => {
      btn.addEventListener('click', () => {
        const type = btn.getAttribute('data-copy-type');
        if (type === 'phone') {
          copyToClipboard(CONFIG.phoneDisplay, `Teléfono copiado: ${CONFIG.phoneDisplay}`);
        } else if (type === 'email') {
          copyToClipboard(CONFIG.email, `Correo copiado: ${CONFIG.email}`);
        }
      });
    });

    if (copyPreviewBtn) {
      copyPreviewBtn.addEventListener('click', () => {
        copyToClipboard(buildWhatsAppMessage(), 'Mensaje copiado al portapapeles.');
      });
    }
  }

  function initFaqAccordion() {
    const triggers = document.querySelectorAll('.faq-trigger');
    triggers.forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const isOpen = trigger.getAttribute('aria-expanded') === 'true';

        triggers.forEach((other) => {
          const panelId = other.getAttribute('aria-controls');
          const panel = panelId ? document.getElementById(panelId) : null;
          other.setAttribute('aria-expanded', 'false');
          if (panel) panel.hidden = true;
        });

        if (!isOpen) {
          const panelId = trigger.getAttribute('aria-controls');
          const panel = panelId ? document.getElementById(panelId) : null;
          trigger.setAttribute('aria-expanded', 'true');
          if (panel) panel.hidden = false;
        }
      });
    });
  }

  initDefaultDate();
  updateClinicStatus();
  updatePreview();
  initServiceButtons();
  initCopyButtons();
  initFaqAccordion();

  if (form) {
    form.addEventListener('input', () => {
      setFormError('');
      updatePreview();
    });
    form.addEventListener('change', () => {
      setFormError('');
      updatePreview();
    });
    form.addEventListener('submit', handleBookingSubmit);
  }
})();

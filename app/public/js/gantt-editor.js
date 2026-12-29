export function validateGanttActivity(values) {
  if (!values.title.trim()) return 'Scrie denumirea activității.';
  for (const field of ['start_date', 'due_date']) {
    const value = values[field];
    const date = new Date(`${value}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
      return 'Completează datele de început și de sfârșit.';
    }
  }
  if (values.due_date < values.start_date) return 'Data de sfârșit trebuie să fie după început sau în aceeași zi.';
  return '';
}

export function createGanttEditorRow(task, { members, draft, saving = false, onSave, onMessage, onOpen }) {
  const isNew = !task;
  const original = task ? {
    title: task.title || '', start_date: task.start_date || '', due_date: task.due_date || '',
    assignee_id: task.assignee_id || (task.assignee_name ? '__current__' : '')
  } : null;
  const values = { ...original, ...draft };
  const form = document.createElement('form');
  form.className = 'gantt-editor-grid';
  form.noValidate = true;
  form.setAttribute('aria-label', isNew ? 'Adaugă activitate în Gantt' : `Editează ${task.title}`);
  let pending = saving;
  let changed = !isNew && Object.keys(draft || {}).some(field => values[field] !== original[field]);
  if (changed) form.classList.add('is-dirty');

  for (const [field, label, type] of [
    ['title', 'Activitate', 'text'], ['assignee_id', 'Responsabil', 'select'],
    ['start_date', 'Început', 'date'], ['due_date', 'Sfârșit', 'date']
  ]) {
    const input = document.createElement(type === 'select' ? 'select' : 'input');
    if (type !== 'select') input.type = type;
    input.dataset.field = field;
    input.className = `gantt-cell-input gantt-cell-${field}`;
    input.setAttribute('aria-label', `${label}${task ? `: ${task.title}` : ' pentru activitatea nouă'}`);
    input.autocomplete = 'off';
    if (field === 'title') { input.placeholder = 'Denumirea activității'; input.maxLength = 500; }
    if (type === 'select') {
      input.append(new Option('Neatribuit', ''));
      members.forEach(member => input.append(new Option(member.email ? `${member.name} · ${member.email}` : member.name, member.id)));
      if (values[field] && !Array.from(input.options).some(option => option.value === values[field])) {
        input.append(new Option(task?.assignee_name || 'Responsabil existent', values[field]));
      }
    }
    input.value = values[field] || '';
    const updateValue = () => {
      values[field] = input.value;
      if (draft) {
        if (original && values[field] === original[field]) delete draft[field];
        else draft[field] = input.value;
      }
      changed = true;
      form.classList.add('is-dirty');
    };
    input.addEventListener('input', updateValue);
    input.addEventListener('change', updateValue);
    form.append(input);
  }

  const actions = document.createElement('div');
  actions.className = 'gantt-editor-actions';
  const save = document.createElement('button');
  save.type = 'submit';
  save.className = isNew ? 'gantt-save-activity btn-primary' : 'gantt-save-activity btn-icon-subtle';
  if (isNew) save.textContent = 'Adaugă';
  else save.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m5 12 4 4L19 6"/></svg>';
  save.setAttribute('aria-label', isNew ? 'Adaugă activitatea' : `Salvează ${task.title}`);
  save.title = isNew ? 'Adaugă activitatea (Enter)' : 'Salvează modificările (Enter)';
  actions.append(save);
  if (task && onOpen) {
    const details = document.createElement('button');
    details.type = 'button';
    details.className = 'btn-icon-subtle gantt-open-activity';
    details.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg>';
    details.title = 'Deschide detaliile activității';
    details.setAttribute('aria-label', `Deschide detaliile: ${task.title}`);
    details.onclick = () => onOpen(task);
    actions.append(details);
  }
  form.append(actions);
  for (const event of ['click', 'pointerdown', 'dragstart']) form.addEventListener(event, e => e.stopPropagation());
  form.addEventListener('keydown', e => {
    e.stopPropagation();
    if (e.key === 'Escape' && original && !pending) {
      Object.assign(values, original);
      if (draft) Object.keys(draft).forEach(field => delete draft[field]);
      form.querySelectorAll('[data-field]').forEach(input => { input.value = values[input.dataset.field]; });
      changed = false;
      form.classList.remove('is-dirty');
      onMessage('Modificările nesalvate au fost anulate.');
    }
  });
  form.addEventListener('focusout', () => {
    if (isNew || !changed) return;
    setTimeout(() => {
      if (form.isConnected && !form.contains(document.activeElement) && !pending) form.requestSubmit();
    }, 0);
  });
  form.onsubmit = async event => {
    event.preventDefault();
    if (pending) return;
    const error = validateGanttActivity(values);
    if (error) { onMessage(error, true); return; }
    const fields = {};
    for (const field of ['title', 'start_date', 'due_date', 'assignee_id']) {
      const value = field === 'title' ? values[field].trim() : values[field];
      if (isNew || value !== original[field]) fields[field] = field === 'assignee_id' ? value || null : value;
    }
    if (!Object.keys(fields).length) return;
    pending = true;
    form.classList.add('is-saving');
    form.querySelectorAll('input, select, button').forEach(input => { input.disabled = true; });
    onMessage('Se salvează activitatea…');
    try {
      await onSave(fields);
      changed = false;
    } catch (error) {
      onMessage(error.message || 'Activitatea nu s-a salvat. Încearcă din nou.', true);
    } finally {
      pending = false;
      form.classList.remove('is-saving');
      form.querySelectorAll('input, select, button').forEach(input => { input.disabled = false; });
    }
  };
  if (saving) {
    form.classList.add('is-saving');
    form.querySelectorAll('input, select, button').forEach(input => { input.disabled = true; });
  }
  return form;
}

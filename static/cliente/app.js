(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const embedded = location.pathname.startsWith('/static/cliente/');
  if (embedded) {
    document.title = 'Panel en vivo · Hallow Agenda';
    $('section-name').textContent = 'Panel en vivo';
    $('workspace-title').textContent = 'Panel en vivo';
  }
  const base = (embedded ? location.origin : window.HALLOW_CONFIG.apiBase).replace(/\/$/, '');
  const assistant = window.createAssistantWidget(request, base);
  const sessionLogin = '/visitas/acceso/?next=/cliente/';
  const productionClient = !embedded && base === 'https://sistema-visitas-kohl.vercel.app';
  for (const link of document.querySelectorAll('[data-site-link]')) link.href = base + '/visitas/';
  $('site-admin').href = base + '/admin/';
  $('site-add-visit').href = base + '/visitas/nuevo/';
  if (!embedded) $('site-panel').href = '/';
  $('evaluation-note').hidden = embedded || !window.HALLOW_CONFIG.evaluation;
  $('evaluation-alternative').hidden = !productionClient;
  let access = null, refresh = null, refreshing = null, version = 0;
  let resource = 'personas', records = {personas:[],visitas:[]}, permissions = {}, editing = null, deleting = null;
  let loading = false, writing = false;
  const model = () => resource === 'personas' ? 'persona' : 'visita';
  const allowed = action => !!permissions[model()]?.[action];
  const notice = (message, kind = 'success') => {
    $('notice').textContent = message; $('notice').className = 'alert alert-' + kind; $('notice').hidden = !message;
  };
  const reset = () => {
    dashboard.stop();
    assistant.hide();
    $('client-menu').hidden = true;
    $('client-menu').setAttribute('aria-expanded', 'false');
    version++; access = refresh = refreshing = null; permissions = {}; records = {personas:[],visitas:[]};
    loading = false;
    $('workspace').hidden = $('logout').hidden = $('site-navigation').hidden = true;
    $('login-panel').hidden = embedded; $('identity').textContent = '';
    $('table-body').replaceChildren(); $('fields').replaceChildren(); $('editor').close(); $('delete-dialog').close();
    $('password').value = ''; editing = deleting = null;
  };
  const explain = data => typeof data === 'string' ? data : Object.entries(data || {}).map(([key,value]) => key === 'detail' ? String(value) : key + ': ' + (Array.isArray(value) ? value.join(' ') : String(value))).join('\n');
  const csrfToken = () => document.cookie.match(/(?:^|;\s*)csrftoken=([^;]+)/)?.[1] || '';
  async function timedFetch(url, options, parentSignal) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (parentSignal?.aborted) abort();
    else parentSignal?.addEventListener('abort', abort, {once:true});
    const timer = setTimeout(abort, 15000);
    try {
      return await fetch(url, {...options, signal:controller.signal});
    } finally {
      clearTimeout(timer);
      parentSignal?.removeEventListener('abort', abort);
    }
  }
  async function sameSitePost(path) {
    const response = await timedFetch(path, {
      method: 'POST', credentials: 'same-origin', cache: 'no-store',
      headers: {'X-CSRFToken': csrfToken(), Accept: 'application/json'},
    });
    if (!response.ok) {
      const error = new Error(response.status === 401 ? 'La sesión venció.' : 'No se pudo completar la solicitud.');
      error.status = response.status;
      throw error;
    }
    return response;
  }
  async function obtainSessionAccess() {
    try {
      const response = await sameSitePost('/cliente/sesion/');
      return await response.json();
    } catch (error) {
      if (error.status === 401) location.replace(sessionLogin);
      throw error;
    }
  }
  async function request(path, {method = 'GET', data, authenticated = true, retry = true, signal} = {}) {
    const current = version;
    let response;
    try {
      response = await timedFetch(base + path, {method, credentials:'omit', cache:'no-store', headers:{Accept:'application/json', ...(data ? {'Content-Type':'application/json'} : {}), ...(authenticated && access ? {Authorization:'Bearer ' + access} : {})}, body:data ? JSON.stringify(data) : undefined}, signal);
    } catch (_) { throw new Error('No se pudo conectar. Revisa la conexión y actualiza el registro antes de repetir una operación.'); }
    if (current !== version) throw new Error('La sesión cambió. Vuelve a iniciar sesión.');
    if (response.status === 401 && authenticated && (refresh || embedded) && retry) {
      if (!refreshing) {
        const rotation = embedded ? obtainSessionAccess() : request('/api/token/refresh/', {method:'POST',data:{refresh},authenticated:false,retry:false});
        refreshing = rotation.then(tokens => {
          if (current === version) access = tokens.access;
        }).finally(() => {
          if (current === version) refreshing = null;
        });
      }
      try {await refreshing;} catch (error) {
        if (current === version && (!embedded || error.status === 401)) reset();
        throw error;
      }
      if (current !== version) throw new Error('La sesión cambió. Vuelve a iniciar sesión.');
      return request(path, {method,data,authenticated,retry:false,signal});
    }
    const payload = response.status === 204 ? null : await response.json().catch(() => ({detail:'El servidor no pudo procesar la solicitud.'}));
    if (!response.ok) {
      if (response.status === 401 && authenticated) reset();
      const error = new Error(response.status === 403 ? 'Tu cuenta no tiene permiso para esta operación.' : explain(payload));
      error.status = response.status;
      throw error;
    }
    return payload;
  }
  const dashboard = window.createReceptionDashboard(request);
  const personName = rut => {
    const person = records.personas.find(row => row.rut === rut);
    return person ? person.nombre + ' ' + person.apellido : rut;
  };
  const dateTime = value => value ? new Intl.DateTimeFormat('es-CL',{dateStyle:'short',timeStyle:'short'}).format(new Date(value)) : 'Pendiente';
  function button(label, action, style = 'outline-light') {
    const b=document.createElement('button'); b.type='button'; b.className='btn btn-sm btn-'+style; b.textContent=label; b.addEventListener('click',action); return b;
  }
  function render() {
    $('create').textContent = 'Añadir ' + model(); $('create').hidden = !allowed('add');
    for (const b of document.querySelectorAll('[data-resource]')) {
      const selected = b.dataset.resource === resource; b.className = 'btn btn-' + (selected?'primary':'outline-light'); b.setAttribute('aria-pressed',String(selected));
    }
    const headings=resource === 'personas' ? ['RUT','Nombre','Apellido','Acciones'] : ['Persona','Motivo','Fecha','Entrada','Salida','Acciones'];
    const tr=document.createElement('tr');
    tr.setAttribute('role','row');
    headings.forEach(text => {const th=document.createElement('th');th.scope='col';th.setAttribute('role','columnheader');th.textContent=text;tr.append(th);});
    $('table-head').replaceChildren(tr); $('table-body').replaceChildren();
    const query=$('search').value.trim().toLocaleLowerCase('es');
    const rows=records[resource].filter(row => (Object.values(row).join(' ')+' '+personName(row.persona)).toLocaleLowerCase('es').includes(query));
    for (const row of rows) {
      const tr=document.createElement('tr');
      tr.setAttribute('role','row');
      const values=resource === 'personas' ? [row.rut,row.nombre,row.apellido] : [personName(row.persona),row.motivo_visita,row.fecha,dateTime(row.hora_entrada),dateTime(row.hora_salida)];
      values.forEach((value,index) => {
        const td=document.createElement('td');
        const label=document.createElement('span');
        label.className='mobile-cell-label';
        label.setAttribute('aria-hidden','true');
        label.textContent=headings[index];
        td.setAttribute('role','cell');
        td.append(label,document.createTextNode(value ?? ''));
        tr.append(td);
      });
      const td=document.createElement('td'), actions=document.createElement('div'); actions.className='actions';
      td.className='table-actions';td.setAttribute('role','cell');
      actions.append(button('Ver',()=>openRecord(row,true)));
      if(allowed('change')) actions.append(button('Editar',()=>openRecord(row)));
      if(allowed('delete')) actions.append(button('Eliminar',()=>askDelete(row),'outline-danger'));
      td.append(actions);tr.append(td);$('table-body').append(tr);
    }
    if (!rows.length) {
      const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=headings.length;td.className='p-4';
      tr.setAttribute('role','row');td.setAttribute('role','cell');
      td.textContent=allowed('view') ? 'No hay registros para mostrar.' : 'Tu cuenta no tiene permiso para consultar este recurso.';
      tr.append(td);$('table-body').append(tr);
    }
    $('count').textContent=rows.length+' registros visibles';
  }
  async function load() {
    if(loading) return;
    loading=true; const current=version; $('loader').hidden=false; $('refresh').disabled=true; $('workspace').setAttribute('aria-busy','true');
    try {
      const entries=await Promise.all(['personas','visitas'].map(async key => {
        const single=key==='personas'?'persona':'visita';
        return [key,permissions[single]?.view ? await request('/api/'+key+'/') : []];
      }));
      if(current!==version) return;
      records=Object.fromEntries(entries);render();
    } catch(error) {if (current === version) notice(error.message,'danger');}
    finally {
      if (current === version) {
        loading=false;$('loader').hidden=true;$('refresh').disabled=false;$('workspace').removeAttribute('aria-busy');
      }
    }
  }
  async function openWorkspace(tokens) {
    access=tokens.access;refresh=tokens.refresh ?? null;$('password').value='';
    const me=await request('/api/me/');permissions=me.permissions;$('identity').textContent=me.username;
    $('login-panel').hidden=$('session-panel').hidden=true;
    $('workspace').hidden=$('logout').hidden=false;
    $('site-navigation').hidden=false;
    $('client-menu').hidden=false;
    const canReadRegister = permissions.persona?.view && permissions.visita?.view;
    $('site-register').hidden = !canReadRegister;
    if (canReadRegister) assistant.show(me.username);
    $('site-add-visit').hidden = !(canReadRegister && permissions.visita.add &&
      permissions.persona.add && permissions.persona.change);
    $('site-admin').hidden=!me.is_staff;
    $('site-game').hidden=!me.mostrar_juego_evaluacion;
    if (permissions.visita?.view) dashboard.start();
    await load();
  }
  async function loadSiteSession() {
    $('session-panel').hidden=false;
    $('session-retry').hidden=true;
    $('session-status').textContent='Abriendo tu sesión…';
    try {
      await openWorkspace(await obtainSessionAccess());
    } catch(error) {
      if (error.status === 401) return;
      reset();
      $('session-retry').hidden=false;
      $('session-status').textContent='No se pudo abrir el panel. Puedes reintentar.';
    }
  }
  $('login-form').addEventListener('submit',async event => {
    event.preventDefault();const submit=event.submitter;submit.disabled=true;submit.textContent='Ingresando…';notice('');
    const username=$('username').value.trim();
    try {
      const tokens=await request('/api/token/',{method:'POST',data:{username,password:$('password').value},authenticated:false});
      await openWorkspace(tokens);
    } catch(error) {
      if (productionClient && username === 'Tomas' && error.status === 401) {
        location.assign($('evaluation-alternative').href);
        return;
      }
      reset();notice(error.message,'danger');
    }
    finally {submit.disabled=false;submit.textContent='Iniciar sesión';}
  });
  $('logout').addEventListener('click',async ()=>{
    if (embedded) {
      $('logout').disabled=true;
      try {
        await sameSitePost('/visitas/salir/');
        reset();
        location.replace(sessionLogin);
      } catch (_) {
        $('logout').disabled=false;
        notice('No se pudo cerrar la sesión. Inténtalo de nuevo.','danger');
      }
      return;
    }
    reset();notice('Sesión cerrada en este cliente.');
  });
  $('session-retry').addEventListener('click',loadSiteSession);
  $('refresh').addEventListener('click',()=>{notice('');load();});
  $('search').addEventListener('input',render);
  document.querySelectorAll('[data-resource]').forEach(b=>b.addEventListener('click',()=>{resource=b.dataset.resource;$('search').value='';render();}));
  const santiagoClock = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Santiago', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  });
  const dayLength = 86_400_000;
  const calendarDay = date => Date.parse(date + 'T00:00:00Z');
  function visitClock(value) {
    if (!value) return {};
    const fields = Object.fromEntries(santiagoClock.formatToParts(new Date(value))
      .map(({type, value}) => [type, value]));
    return {date: `${fields.year}-${fields.month}-${fields.day}`, time: `${fields.hour}:${fields.minute}`};
  }

  function visitFields(row) {
    const entered = visitClock(row?.hora_entrada);
    const exited = visitClock(row?.hora_salida);
    field('fecha', 'Fecha de la visita', 'date', row?.fecha);
    const entry = field('hora_entrada', 'Hora de entrada (Chile)', 'time', entered.time);
    const exit = field('hora_salida', 'Hora de salida (opcional, Chile)', 'time', exited.time, false);
    const hint = document.createElement('small');
    hint.className = 'form-text';
    hint.id = 'visit-exit-hint';
    hint.textContent = 'Si eliges una hora futura, la visita saldrá de la sala 3D cuando llegue esa hora.';
    exit.setAttribute('aria-describedby', hint.id);
    exit.after(hint);
    const offset = field('salida_dias', 'Días después de la entrada', 'number',
      exited.date ? (calendarDay(exited.date) - calendarDay(entered.date)) / dayLength : 0, false);
    offset.min = '0';
    offset.step = '1';
    let manualOffset = Boolean(exited.date);
    const updateExitDay = () => {
      offset.parentElement.hidden = !exit.value;
      offset.disabled = !exit.value;
      if (!manualOffset && exit.value && entry.value) {
        offset.value = exit.value < entry.value ? '1' : '0';
      }
    };
    offset.addEventListener('input', () => { manualOffset = true; });
    entry.addEventListener('input', updateExitDay);
    exit.addEventListener('input', updateExitDay);
    updateExitDay();
  }

  function visitDateTimes(data, row) {
    const entered = visitClock(row?.hora_entrada);
    const exited = visitClock(row?.hora_salida);
    const date = row?.fecha === data.fecha && entered.date ? entered.date : data.fecha;
    const entry = data.hora_entrada;
    const exit = data.hora_salida;
    const offset = Number(data.salida_dias ?? 0);
    const exitDay = new Date(calendarDay(date) + offset * dayLength);
    if (exit && (!Number.isSafeInteger(offset) || offset < 0 ||
      !Number.isFinite(exitDay.getTime()) || exitDay.getUTCFullYear() > 9999)) {
      throw new Error('Indica una cantidad de días válida para la salida.');
    }
    if (exit && offset === 0 && exit < entry && (entry !== entered.time || exit !== exited.time)) {
      throw new Error('La salida es anterior a la entrada. Si la visita pasó la medianoche, indica un día después de la entrada.');
    }
    // Preserve the original offset and seconds when an existing time wasn't edited.
    data.hora_entrada = entered.date === date && entered.time === entry
      ? row.hora_entrada : `${date}T${entry}`;
    if (exit) {
      const exitDate = exitDay.toISOString().slice(0, 10);
      data.hora_salida = exited.date === exitDate && exited.time === exit
        ? row.hora_salida : `${exitDate}T${exit}`;
    } else {
      data.hora_salida = null;
    }
    delete data.salida_dias;
  }
  function field(name,label,type,value='',required=true) {
    const box=document.createElement('div');box.className='mb-3';
    const text=document.createElement('label');text.htmlFor='field-'+name;text.className='form-label';text.textContent=label;
    const input=document.createElement(type==='select'?'select':type==='textarea'?'textarea':'input');input.id='field-'+name;input.name=name;input.className=type==='select'?'form-select':'form-control';input.required=required;
    if(type==='select') {
      const empty=document.createElement('option');empty.value='';empty.textContent='Selecciona una persona';input.append(empty);
      for(const person of records.personas) {const option=document.createElement('option');option.value=person.rut;option.textContent=person.nombre+' '+person.apellido+' · '+person.rut;input.append(option);}
      if(value && !records.personas.some(p=>p.rut===value)) {const option=document.createElement('option');option.value=value;option.textContent=value;input.append(option);}
    } else if(type!=='textarea') input.type=type;
    input.value=value ?? '';
    if(name==='motivo_visita') input.maxLength=320;
    if(['nombre','apellido'].includes(name)) input.maxLength=50;
    box.append(text,input);$('fields').append(box);return input;
  }
  function openRecord(row=null,readonly=false) {
    editing=row;$('fields').replaceChildren();$('form-error').hidden=true;$('save').hidden=readonly;
    $('editor-title').textContent=(readonly?'Detalle de ':row?'Editar ':'Añadir ')+model();
    if(resource==='personas') {
      field('rut','RUT','text',row?.rut).readOnly=!!row;
      field('nombre','Nombre','text',row?.nombre);field('apellido','Apellido','text',row?.apellido);
    } else {
      field('persona','Persona','select',row?.persona);field('motivo_visita','Motivo de la visita','textarea',row?.motivo_visita);
      visitFields(row);
    }
    if(readonly) $('fields').querySelectorAll('input,textarea,select').forEach(input=>input.disabled=true);
    $('editor').showModal();
  }
  $('create').addEventListener('click',()=>openRecord());$('cancel').addEventListener('click',()=>$('editor').close());
  $('editor').addEventListener('cancel',event=>{if(writing)event.preventDefault();});
  $('record-form').addEventListener('submit',async event=>{
    event.preventDefault();if(writing)return;writing=true;$('save').disabled=$('cancel').disabled=true;$('form-error').hidden=true;
    const data=Object.fromEntries(new FormData(event.target));
    const path='/api/'+resource+'/'+(editing?encodeURIComponent(editing.rut??editing.id)+'/':'');
    try {
      if (resource === 'visitas') visitDateTimes(data, editing);
      await request(path,{method:editing?'PATCH':'POST',data});$('editor').close();notice('Registro guardado.');await load();
    }
    catch(error){$('form-error').textContent=error.message;$('form-error').hidden=false;}
    finally{writing=false;$('save').disabled=$('cancel').disabled=false;}
  });
  function askDelete(row) {deleting={resource,id:row.rut??row.id};$('delete-description').textContent='Se eliminará '+(row.nombre?row.nombre+' '+row.apellido:row.motivo_visita)+'.';$('delete-dialog').showModal();}
  $('delete-cancel').addEventListener('click',()=>$('delete-dialog').close());
  $('delete-dialog').addEventListener('cancel',event=>{if(writing)event.preventDefault();});
  $('delete-confirm').addEventListener('click',async()=>{
    if(writing||!deleting)return;writing=true;$('delete-confirm').disabled=$('delete-cancel').disabled=true;
    try{await request('/api/'+deleting.resource+'/'+encodeURIComponent(deleting.id)+'/',{method:'DELETE'});$('delete-dialog').close();notice('Registro eliminado.');await load();}
    catch(error){$('delete-dialog').close();notice(error.message,'danger');}
    finally{writing=false;$('delete-confirm').disabled=$('delete-cancel').disabled=false;}
  });
  if (embedded) {
    if (csrfToken()) loadSiteSession();
    else location.replace('/cliente/');
    window.addEventListener('pageshow',event=>{if(event.persisted) location.reload();});
  } else {
    $('login-panel').hidden=false;
  }
})();

(() => {
  const panel = document.getElementById('tab-investimentos');
  if (!panel) return;

  const prefix = 'investimento:';
  const imported = typeof PRIVATE_INVESTMENTS === 'undefined'
    ? {properties:[], rows:[], documents:{}} : PRIVATE_INVESTMENTS;
  const types = {
    fatura: 'Fatura', pagamento: 'Pagamento de fatura', custo: 'Outro custo',
    receita: 'Receita / recebimento', participacao: 'Participação no imóvel', capital: 'Entrada de capital',
    retorno: 'Devolução de capital', resultado: 'Lucro ou perda atribuída',
    distribuicao: 'Pagamento de lucro', pendente: 'Movimento sem valor no Excel',
    fluxoEntrada: 'Entrada em cashflow', fluxoSaida: 'Saída em cashflow',
    revisao: 'Custo sem projeto no Excel'
  };
  const currency = new Intl.NumberFormat('pt-PT', {style:'currency', currency:'EUR'});
  const firmKey = value => value.trim().toLocaleLowerCase('pt-PT');
  const portfolioCompanies = new Map((imported.indicadores || []).map(({firma}) => [firmKey(firma),firma]));
  const companyAliases = new Map([['expoent','expoentabsoluto'],['horizonte','horizonte abastado']]);
  const portfolioKey = value => companyAliases.get(firmKey(value)) || firmKey(value);
  const companyStorageKey = 'capital_investment_companies';
  function loadCompanies() {
    try {
      const saved = JSON.parse(localStorage.getItem(companyStorageKey) || '[]');
      return Array.isArray(saved) ? saved.filter(name => typeof name === 'string' && name.trim()) : [];
    } catch (error) {
      return [];
    }
  }
  for (const name of [...loadCompanies(), ...propertyItems.filter(item => item.investimento && item.firma).map(item => item.firma)]) {
    if (!portfolioCompanies.has(portfolioKey(name))) portfolioCompanies.set(firmKey(name),name);
  }
  const money = cents => currency.format(cents / 100);
  let rows = [];
  let editing = null;
  let refreshVersion = 0;
  let view = 'company';

  panel.innerHTML = `
    <article class="content-card">
      <div class="card-heading"><div><h2>Investimentos</h2>
        <p>Consulte cada firma, os imóveis em que participa e o capital e resultado de cada operação.</p>
      </div></div>
      <p class="ci-local">Os registos e documentos desta versão são guardados neste navegador.</p>
      <div class="inline-tabs" role="group" aria-label="Tipo de consulta">
        <button type="button" class="inline-tab active" id="investmentByCompany" aria-pressed="true">Por empresa</button>
        <button type="button" class="inline-tab" id="investmentByProperty" aria-pressed="false">Por imóvel</button>
      </div>
      <div class="ci-fields">
        <label id="investmentFirmField">Empresa<select id="investmentFirm"></select></label>
        <label>Pesquisar por referência<input id="investmentReferenceSearch" type="search" placeholder="Ex.: CI197 ou EXP33" autocomplete="off" aria-controls="investmentProperty" aria-describedby="investmentReferenceStatus"><small id="investmentReferenceStatus" aria-live="polite"></small></label>
        <label>Imóvel<select id="investmentProperty"></select></label>
        <div class="ci-actions">
          <button type="button" class="row-action" id="investmentNewCompany">Nova empresa</button>
          <button type="button" class="row-action" id="investmentNewAsset" disabled>Novo imóvel</button>
          <button type="button" class="row-action" id="investmentAssignAsset" hidden>Associar a empresa</button>
        </div>
      </div>
      <form class="ci-editor" id="investmentCompanyForm" hidden>
        <h3>Nova empresa</h3>
        <div class="ci-fields"><label>Nome da empresa<input name="company" required maxlength="120"></label></div>
        <div class="ci-actions">
          <button class="row-action" type="submit">Guardar empresa</button>
          <button class="row-action" type="button" id="investmentCompanyCancel">Cancelar</button>
        </div>
      </form>
      <form class="ci-editor" id="investmentAssetForm" hidden>
        <h3 id="investmentAssetTitle">Novo imóvel</h3>
        <div class="ci-fields">
          <label>Empresa compradora<select name="firm" required></select></label>
          <label>Referência do imóvel<input name="ref" required maxlength="40"></label>
          <label>Referência # CTB<input name="ctb" maxlength="60"></label>
          <label>Designação do imóvel<input name="name" required maxlength="160"></label>
          <label>Morada<input name="address" maxlength="240"></label>
          <label>Concelho<input name="municipality" maxlength="100"></label>
        </div>
        <div class="ci-actions">
          <button class="row-action" type="submit">Guardar imóvel</button>
          <button class="row-action" type="button" id="investmentAssetCancel">Cancelar</button>
        </div>
      </form>
      <div class="ci-section-title"><h3>Resumo da seleção</h3><button type="button" class="row-action" id="investmentNew" disabled>Novo registo</button></div>
      <div class="kpi-grid" id="investmentTotals"></div>
      <p id="investmentNotice" role="status"></p>
      <section id="investmentProjectSummary" hidden>
        <div class="ci-section-title"><h3>Dados do projeto no Excel</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Empresa do mapa</th><th>Referência CI e imóvel</th><th>Artigo</th><th>Compra</th><th>Venda</th><th>CPCV compra</th><th>CPCV venda</th></tr></thead>
        <tbody id="investmentProjectRows"></tbody></table></div>
      </section>
      <form class="ci-editor" id="investmentForm" hidden>
        <div class="ci-fields">
          <label>Tipo de registo<select name="type" required></select></label>
          <label>Firma<input name="firm" list="investmentFirms" required maxlength="120"><datalist id="investmentFirms"></datalist></label>
          <label>Imóvel<select name="property"></select></label>
          <label>Data<input name="date" type="date" required></label>
          <label>Valor (€)<input name="amount" type="number" step="0.01" max="999999999.99" required></label>
          <label data-investment-cost>ID custo no Excel<input name="costId" maxlength="60"></label>
          <label data-investment-cost>Tipo de custo<input name="category" list="investmentCostTypes" maxlength="60">
            <datalist id="investmentCostTypes"><option value="AQU"><option value="CPCV"><option value="ECV"><option value="PUB"><option value="VEN"><option value="Obras"><option value="OUT"></datalist>
          </label>
          <label id="investmentInvoiceField" hidden>Fatura a pagar<select name="invoice"></select></label>
          <label id="investmentReferenceField">Referência do documento<input name="reference" maxlength="100"></label>
          <label id="investmentDueField" hidden>Vencimento<input name="due" type="date"></label>
          <label data-investment-cost>Fornecedor<input name="supplier" maxlength="160"></label>
          <label id="investmentPaymentStatusField" hidden>Estado do pagamento<select name="paidStatus">
            <option value="">Por confirmar</option><option value="Pago">Pago</option><option value="Por pagar">Por pagar</option>
          </select></label>
          <label data-investment-settlement>Data de pagamento<input name="paymentDate" type="date"></label>
          <label data-investment-settlement>Pago por<input name="paidBy" list="investmentFirms" maxlength="120"></label>
          <label id="investmentShareField" hidden>Percentagem acordada, se aplicável<input name="share" type="number" min="0.01" max="100" step="0.01"></label>
          <label id="investmentRuleField" hidden>Regra de partilha acordada<input name="rule" maxlength="240"></label>
          <label>Descrição<input name="description" required maxlength="240"></label>
          <label>Observações<textarea name="notes" maxlength="1200"></textarea></label>
          <label>Documentos<input name="files" type="file" multiple></label>
        </div>
        <div class="ci-actions"><button class="row-action" type="submit">Guardar registo</button>
          <button class="row-action" type="button" id="investmentCancel">Cancelar</button></div>
      </form>
      <div class="ci-section-title"><h3 id="investmentHoldingsTitle">Empresas</h3></div>
      <div class="table-wrap"><table><thead><tr><th id="investmentHoldingPrimary" scope="col">Empresa</th><th id="investmentHoldingSecondary" scope="col">Imóveis</th><th>Capital entregue</th><th>Capital devolvido</th><th>Lucro atribuído</th><th>Lucro pago</th></tr></thead>
      <tbody id="investmentHoldings"></tbody></table></div>
      <section id="investmentRecords" hidden>
        <div class="ci-section-title"><h3 id="investmentRecordsTitle">Registos e documentos</h3></div>
        <div class="table-wrap"><table><thead><tr><th>Data</th><th>Firma / imóvel</th><th>Tipo</th><th>Descrição</th><th>Valor</th><th>Documentos</th><th>Ações</th></tr></thead><tbody id="investmentRows"></tbody></table></div>
      </section>
      <section id="investmentImported" hidden>
        <div class="ci-section-title"><h3>Documentos do imóvel importados</h3></div>
        <div class="download-list" id="investmentImportedLinks"></div>
      </section>
      <details id="investmentSourceIndicators" hidden>
        <summary>Indicadores e resultados do Excel</summary>
        <p>Valores guardados nos ficheiros de origem à data da importação.</p>
        <div id="investmentIndicatorTables"></div>
      </details>
    </article>`;
  const byId = id => document.getElementById('investment' + id);
  const form = byId('Form');
  const assetForm = byId('AssetForm');
  const companyForm = byId('CompanyForm');
  const fields = form.elements;
  const firm = byId('Firm');
  const property = byId('Property');
  const referenceSearch = byId('ReferenceSearch');
  const referenceKey = value => String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g,'');
  const notice = message => { byId('Notice').textContent = message; };
  const assets = () => [
    ...propertyItems.filter(item => item.ref),
    ...imported.properties.filter(item => !propertyItems.some(asset => asset.ref === item.ref))
  ];
  const assetLabel = ref => {
    const item = assets().find(asset => asset.ref === ref);
    return ref ? [...new Set([ref, item?.ctb, item?.imovelTabela || item?.morada].filter(Boolean))].join(' · ') : 'Custos gerais da firma';
  };
  const sum = (items, type) => items.reduce((total, row) => total + (row.type === type ? row.amount : 0), 0);

  function setOptions(select, options, value) {
    select.replaceChildren(...options.map(([key, label]) => new Option(label, key)));
    if (options.some(([key]) => key === value)) select.value = value;
  }

  function renderTable(body, entries, columns, empty) {
    body.replaceChildren();
    if (!entries.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = columns;
      cell.textContent = empty;
    }
    for (const entry of entries) {
      const line = body.insertRow();
      for (const value of entry) {
        const cell = line.insertCell();
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value;
      }
    }
  }

  function action(label, callback) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'row-action';
    button.textContent = label;
    button.addEventListener('click', callback);
    return button;
  }

  function render() {
    const holdings = new Map();
    const investmentAssets = [
      ...imported.properties,
      ...propertyItems.filter(item => item.investimento || rows.some(row => row.property === item.ref))
    ];
    const positions = investmentAssets.flatMap(item => {
      const firms = [item.firma,...(item.fichasExcel || []).map(line => line.empresa)];
      return firms.map(name => ({firm:name,property:item.ref}));
    });
    for (const entry of [...positions, ...rows]) {
      if (!entry.firm?.trim()) continue;
      const key = portfolioKey(entry.firm);
      if (entry.property && portfolioCompanies.has(key)) {
        holdings.set(JSON.stringify([key,entry.property]), {firm:portfolioCompanies.get(key),property:entry.property});
      }
    }
    setOptions(firm, [['','Todas as empresas'], ...[...portfolioCompanies].sort((a,b) => a[1].localeCompare(b[1],'pt'))], firm.value);
    byId('Firms').replaceChildren(...[...portfolioCompanies.values()].map(name => new Option(name)));
    const visibleHoldings = [...holdings.values()].filter(entry => !firm.value || firmKey(entry.firm) === firm.value);
    const refs = new Set(visibleHoldings.map(entry => entry.property));
    const query = referenceKey(referenceSearch.value);
    const matchingRefs = [...refs].filter(ref => {
      if (!query) return true;
      const importedAsset = imported.properties.find(item => item.ref === ref);
      const linked = propertyItems.filter(item => item.ref === ref || referenceKey(item.ctb) === referenceKey(ref));
      const codes = [ref, importedAsset?.ctb, importedAsset?.ci, ...(importedAsset?.referenciasCI || []),
        ...linked.flatMap(item => [item.ref,item.ctb])];
      return codes.some(code => referenceKey(code).includes(query));
    });
    const propertyPrompt = view === 'property' ? 'Selecione um imóvel' : 'Todos os imóveis e custos gerais';
    setOptions(property, [['',propertyPrompt], ...matchingRefs.sort((a,b) => a.localeCompare(b,'pt',{numeric:true}))
      .map(ref => [ref,assetLabel(ref)])], property.value);
    byId('ReferenceStatus').textContent = query ? (matchingRefs.length === 0 ? 'Nenhum imóvel encontrado.'
      : matchingRefs.length === 1 ? '1 imóvel encontrado. Prima Enter para abrir.'
        : matchingRefs.length + ' imóveis encontrados. Escolha um na lista.') : '';
    byId('AssignAsset').hidden = !imported.properties.some(item => item.ref === property.value && !item.firma) ||
      propertyItems.some(item => item.ref === property.value);
    const waitingForProperty = view === 'property' && !property.value;
    const visible = rows.filter(row => !waitingForProperty && (!firm.value || portfolioKey(row.firm) === firm.value) &&
      (!property.value || row.property === property.value));
    const hasSelection = Boolean(firm.value || property.value);
    const displayedRows = property.value ? rows.filter(row => row.property === property.value) : firm.value ? visible : [];
    byId('Records').hidden = !hasSelection;
    byId('RecordsTitle').textContent = property.value ? 'Registos e participantes do projeto' : 'Registos e documentos';
    const projectRows = imported.properties.find(item => item.ref === property.value)?.fichasExcel || [];
    byId('ProjectSummary').hidden = !projectRows.length;
    const datedAmount = (value, date) => [value == null ? '' : money(value),date].filter(Boolean).join(' · ') || '—';
    renderTable(byId('ProjectRows'), projectRows.map(item => [
      item.empresa, [item.ci,item.nome,item.morada].filter(Boolean).join(' · '), item.artigo || '—',
      datedAmount(item.compra,item.dataCompra), datedAmount(item.venda,item.dataVenda),
      datedAmount(item.cpcvCompra,item.dataCpcvCompra),datedAmount(item.cpcvVenda,item.dataCpcvVenda)
    ]),7,'');
    renderSourceIndicators();
    const totals = [
      ['Receitas registadas',sum(visible,'receita')],
      ['Custos registados',sum(visible,'fatura') + sum(visible,'custo')],
      ['Faturas por pagar',sum(visible,'fatura') - sum(visible,'pagamento')],
      ['Capital por devolver',sum(visible,'capital') - sum(visible,'retorno')],
      ['Lucro ou perda atribuída',sum(visible,'resultado')],
      ['Lucro pago',sum(visible,'distribuicao')]
    ];
    byId('Totals').replaceChildren(...totals.map(([label, amount]) => {
      const card = document.createElement('article');
      card.className = 'kpi-card';
      const title = document.createElement('span');
      title.textContent = label;
      const value = document.createElement('strong');
      value.textContent = money(amount);
      card.append(title,value);
      return card;
    }));
    byId('Totals').hidden = waitingForProperty;
    const listedHoldings = new Map(visibleHoldings
      .filter(entry => !waitingForProperty && (!property.value || entry.property === property.value))
      .map(entry => [JSON.stringify([portfolioKey(entry.firm),entry.property]),entry]));
    if (view === 'property' && property.value) {
      for (const row of visible) {
        const key = JSON.stringify([portfolioKey(row.firm),row.property]);
        if (!listedHoldings.has(key)) listedHoldings.set(key,{firm:row.firm,property:row.property});
      }
    }
    const companyOverview = view === 'company' && !firm.value;
    byId('HoldingsTitle').textContent = companyOverview ? 'Empresas' : 'Imóveis e participações';
    byId('HoldingPrimary').textContent = companyOverview ? 'Empresa' : 'Imóvel';
    byId('HoldingSecondary').textContent = companyOverview ? 'Imóveis' : 'Empresa';
    const participationColumns = ['capital','retorno','resultado','distribuicao'];
    const companyRows = [...firm.options].filter(option => option.value).map(option => {
      const positions = [...listedHoldings.values()].filter(entry => firmKey(entry.firm) === option.value);
      const related = visible.filter(row => portfolioKey(row.firm) === option.value);
      return [action(option.text, () => {
        firm.value = option.value;
        property.value = '';
        referenceSearch.value = '';
        render();
      }), positions.length, ...participationColumns.map(type =>
        related.some(row => row.type === type) ? money(sum(related,type)) : '—')];
    });
    const holdingRows = [...listedHoldings.values()].map(entry => {
      const related = visible.filter(row => row.property === entry.property && portfolioKey(row.firm) === firmKey(entry.firm));
      return [action(assetLabel(entry.property), () => {
        referenceSearch.value = '';
        if (view === 'company') firm.value = firmKey(entry.firm);
        render();
        property.value = entry.property;
        render();
      }), entry.firm, ...participationColumns.map(type =>
        related.some(row => row.type === type) ? money(sum(related,type)) : '—')];
    });
    renderTable(byId('Holdings'), companyOverview ? companyRows : holdingRows,
      6, waitingForProperty ? 'Selecione um imóvel para consultar a ficha.' : 'Sem imóveis para esta seleção.');
    renderTable(byId('Rows'), displayedRows.sort((a,b) => b.date.localeCompare(a.date)).map(row => {
      const documents = document.createElement('div');
      documents.className = 'download-list';
      for (const file of row.files) documents.append(action(file.name, () => {
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }));
      return [row.date, row.firm + ' · ' + assetLabel(row.property),
        [types[row.type],row.category].filter(Boolean).join(' · '),
        [row.description,row.supplier,row.costId && 'ID custo ' + row.costId,row.reference,
          row.due && 'Vencimento ' + row.due,row.paidStatus,
          row.paymentDate && 'Pagamento ' + row.paymentDate,row.paidBy && 'Pago por ' + row.paidBy,
          row.share && row.share + '%',row.rule,row.notes,row.sourceFirm && 'Origem: ' + row.sourceFirm,
          row.alsoIn?.length && 'Também em ' + [...new Set(row.alsoIn)].join(', ')].filter(Boolean).join(' · '),
        row.amount === null ? '—' : money(row.amount), documents,
        ['fluxoEntrada','fluxoSaida','revisao'].includes(row.type) ? 'Origem Excel' : action('Editar', () => openForm(row))];
    }), 7, 'Ainda não há registos nesta seleção.');
    const files = Object.entries(imported.documents).flatMap(([ref, documents]) =>
      (!property.value || property.value === ref) &&
      displayedRows.some(row => row.property === ref) ? documents : []);
    byId('Imported').hidden = !files.length;
    byId('ImportedLinks').replaceChildren(...files.map(file => {
      const link = document.createElement('a');
      link.className = 'doc-chip';
      link.href = file.path;
      link.download = file.label;
      link.textContent = file.label;
      return link;
    }));
  }

  function renderSourceIndicators() {
    const container = byId('IndicatorTables');
    container.replaceChildren();
    const projectTables = new Set(['RESUMO_PROJETO','RESULTADOS','RISCO_EXPOSICAO']);
    for (const source of imported.indicadores || []) {
      if (firm.value && firmKey(source.firma) !== firm.value && !property.value) continue;
      if (!firm.value && !property.value) continue;
      for (const [name,table] of Object.entries(source.tabelas)) {
        const entries = property.value
          ? (projectTables.has(name) ? table.records.filter(row => String(row[0]).trim().toUpperCase() === property.value) : [])
          : table.records;
        if (!entries.length) continue;
        const heading = document.createElement('h4');
        heading.textContent = source.firma + ' · ' + name.replaceAll('_',' ');
        const wrapper = document.createElement('div');
        wrapper.className = 'table-wrap';
        const element = document.createElement('table');
        const header = element.createTHead().insertRow();
        for (const title of table.headers) {
          const cell = document.createElement('th');
          cell.textContent = title || '';
          header.append(cell);
        }
        renderTable(element.createTBody(), entries.map(row => row.map((value,index) =>
          typeof value === 'number' && String(table.headers[index]).includes('€') ? money(Math.round(value * 100)) : value ?? '—'
        )),table.headers.length,'');
        wrapper.append(element);
        container.append(heading,wrapper);
      }
    }
    byId('SourceIndicators').hidden = !container.childElementCount;
  }

  async function refresh() {
    const version = ++refreshVersion;
    const db = await openDocDb();
    const stored = await new Promise((resolve,reject) => {
      const request = db.transaction(DOC_STORE).objectStore(DOC_STORE)
        .getAll(IDBKeyRange.bound(prefix,prefix + '\uffff'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
      db.close();
    });
    if (version !== refreshVersion) return;
    const records = new Map(imported.rows.map(row => [row.id,row]));
    for (const row of stored) records.set(row.id,row);
    rows = [...records.values()].map(row => {
      const owner = propertyItems.find(item => item.ref === row.property)?.firma;
      return owner && row.firm === 'Firma por confirmar' ? {...row, firm:owner} : row;
    });
    render();
    byId('New').disabled = false;
    byId('NewAsset').disabled = false;
  }

  function openAssetForm(asset = null) {
    assetForm.reset();
    assetForm.hidden = false;
    companyForm.hidden = true;
    form.hidden = true;
    const inputs = assetForm.elements;
    byId('AssetTitle').textContent = asset ? 'Associar imóvel importado a uma empresa' : 'Novo imóvel';
    const selectedFirm = firm.value ? firm.selectedOptions[0].text : '';
    const options = [...portfolioCompanies.values()].sort((a,b) => a.localeCompare(b,'pt'));
    setOptions(inputs.firm, [['','Selecione a empresa'], ...options.map(name => [name,name])], selectedFirm);
    inputs.ref.value = asset?.ref || '';
    inputs.ref.readOnly = Boolean(asset);
    inputs.namedItem('name').value = asset?.imovelTabela || '';
    (inputs.firm.value ? inputs.ref : inputs.firm).focus();
  }

  assetForm.addEventListener('submit', async event => {
    event.preventDefault();
    const inputs = assetForm.elements;
    const company = inputs.firm.value.trim();
    const ref = inputs.ref.value.trim().toUpperCase();
    const name = inputs.namedItem('name').value.trim();
    if (!company || !ref || !name) return notice('Preencha a empresa, a referência e a designação do imóvel.');
    const duplicate = assets().some(item => normText(item.ref) === normText(ref));
    const importedOnly = inputs.ref.readOnly && !propertyItems.some(item => normText(item.ref) === normText(ref));
    if (duplicate && !importedOnly) return notice('Já existe um imóvel com esta referência. Selecione-o na lista.');
    const label = byId('Firms');
    const existingCompany = [...label.options].find(option => firmKey(option.value) === firmKey(company));
    const row = analysePropertyDocs({
      ref, firma:existingCompany?.value || company, ctb:inputs.ctb.value.trim(), imovelTabela:name,
      morada:inputs.address.value.trim() || 'Sem morada',
      concelho:inputs.municipality.value.trim() || 'Sem concelho',
      distrito:'Sem distrito', natureza:'Sem natureza', tipologia:'Sem tipologia',
      estado:canonicalPropertyStatus('Comprado'), operacional:'Por tratar',
      prioridade:'Normal', fotos:'Por validar', documentacao:'Por validar',
      downloads:[], docStates:{}, bloco:'CRM', investimento:true
    });
    const next = [row,...propertyItems];
    try {
      localStorage.setItem(PROPERTY_STORAGE_KEY, JSON.stringify(next));
    } catch (error) {
      return notice('Não foi possível guardar a ficha do imóvel neste navegador.');
    }
    propertyItems = next;
    assetForm.hidden = true;
    try {
      fillPropertyFilters();
      renderPropertyOverview();
      renderProperties();
      refreshProspectProperties();
      await refresh();
      referenceSearch.value = '';
      if (view === 'company') firm.value = firmKey(row.firma);
      render();
      property.value = row.ref;
      render();
      notice('Imóvel guardado na carteira da empresa. Pode lançar o primeiro movimento.');
    } catch (error) {
      notice('Imóvel guardado. Reabra Investimentos para atualizar a consulta.');
    }
  });

  function syncFields() {
    const type = fields.type.value;
    const isInvoice = type === 'fatura';
    const isPayment = type === 'pagamento';
    const isResult = type === 'resultado';
    const isCost = type === 'custo';
    const isParticipation = type === 'participacao';
    byId('InvoiceField').hidden = !isPayment;
    fields.invoice.required = isPayment;
    byId('DueField').hidden = !isInvoice;
    form.querySelectorAll('[data-investment-cost]').forEach(label => { label.hidden = !isInvoice && !isCost; });
    byId('PaymentStatusField').hidden = !isCost;
    form.querySelectorAll('[data-investment-settlement]').forEach(label => {
      label.hidden = !isPayment && (!isCost || fields.paidStatus.value !== 'Pago');
    });
    fields.supplier.required = fields.reference.required = isInvoice;
    byId('ShareField').hidden = !isParticipation;
    byId('RuleField').hidden = !isResult && !isParticipation;
    fields.rule.required = isResult;
    fields.amount.min = isResult ? '-999999999.99' : '0.01';
    fields.amount.closest('label').hidden = isParticipation;
    fields.amount.disabled = isParticipation;
    fields.amount.required = type !== 'pendente' && !isParticipation;
    fields.date.required = !editing || Boolean(editing.date);
    fields.property.required = ['participacao','capital','retorno','resultado','distribuicao'].includes(type);
    const invoices = rows.filter(row => row.type === 'fatura' &&
      firmKey(row.firm) === firmKey(fields.firm.value) && row.property === fields.property.value);
    setOptions(fields.invoice, [['','Selecione a fatura'], ...invoices.map(row =>
      [row.id, [row.reference,row.supplier,money(row.amount)].join(' · ')])], fields.invoice.value);
  }

  function openForm(row = null) {
    assetForm.hidden = true;
    companyForm.hidden = true;
    editing = row;
    form.reset();
    setOptions(fields.type, Object.entries(types).filter(([type]) =>
      !['pendente','fluxoEntrada','fluxoSaida','revisao'].includes(type) || row?.type === type), row?.type);
    fields.type.disabled = Boolean(row && row.type !== 'pendente');
    const refs = new Set(assets().map(item => item.ref));
    if (row?.property) refs.add(row.property);
    setOptions(fields.property, [['','Sem imóvel · custos gerais'], ...[...refs].map(ref => [ref,assetLabel(ref)])], row?.property ?? property.value);
    fields.firm.value = row?.firm || (firm.value && firm.selectedOptions[0].text) ||
      assets().find(item => item.ref === fields.property.value)?.firma || '';
    for (const key of ['date','description','reference','due','supplier','rule','share','costId','category','paidStatus','paymentDate','paidBy','notes']) {
      fields[key].value = row?.[key] || '';
    }
    if (!row) fields.date.value = new Date().toLocaleDateString('sv-SE', {timeZone:'Europe/Lisbon'});
    fields.amount.value = row?.amount == null ? '' : row.amount / 100;
    syncFields();
    fields.invoice.value = row?.invoice || '';
    form.hidden = false;
    fields.firm.focus();
  }

  form.addEventListener('change', event => {
    if (event.target === fields.property && !editing && !firm.value) {
      fields.firm.value ||= assets().find(item => item.ref === fields.property.value)?.firma || '';
    }
    syncFields();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    const row = {id:editing?.id || prefix + crypto.randomUUID(), amount:fields.amount.disabled || fields.amount.value === '' ? null : Math.round(Number(fields.amount.value)*100),
      files:[...(editing?.files || []), ...fields.files.files]};
    if (editing?.sourceFirm) row.sourceFirm = editing.sourceFirm;
    if (editing?.alsoIn) row.alsoIn = editing.alsoIn;
    for (const key of ['type','firm','property','date','description','reference','notes']) row[key] = fields[key].value.trim();
    if (row.type === 'fatura' || row.type === 'custo') {
      for (const key of ['costId','category','supplier']) row[key] = fields[key].value.trim();
    }
    if (row.type === 'custo') row.paidStatus = fields.paidStatus.value;
    if (row.type === 'pagamento' || row.paidStatus === 'Pago') {
      row.paymentDate = fields.paymentDate.value;
      row.paidBy = fields.paidBy.value.trim();
    }
    if (row.type === 'fatura') {
      row.due = fields.due.value;
      if (!row.supplier || !row.reference) return notice('Indique o fornecedor e a referência da fatura.');
      if (rows.some(item => item.id !== row.id && item.type === 'fatura' && firmKey(item.firm) === firmKey(row.firm) &&
          firmKey(item.supplier) === firmKey(row.supplier) && firmKey(item.reference) === firmKey(row.reference))) {
        return notice('Já existe uma fatura com a mesma referência para este fornecedor e firma.');
      }
      const linked = rows.filter(item => item.invoice === row.id);
      if (linked.some(item => firmKey(item.firm) !== firmKey(row.firm) || item.property !== row.property) ||
          sum(linked,'pagamento') > row.amount) return notice('A fatura tem pagamentos associados. Verifique a firma, o imóvel e o valor.');
    }
    if (row.type === 'resultado') {
      row.rule = fields.rule.value.trim();
      if (!row.rule) return notice('Indique a regra de partilha acordada.');
    }
    if (row.type === 'participacao') {
      row.rule = fields.rule.value.trim();
      row.share = fields.share.value;
    }
    if (!row.firm || !row.description) return notice('Preencha a firma e a descrição.');
    if (row.type === 'pagamento') {
      row.invoice = fields.invoice.value;
      const invoice = rows.find(item => item.id === row.invoice);
      const otherPayments = rows.filter(item => item.invoice === row.invoice && item.id !== row.id);
      if (!invoice || sum(otherPayments,'pagamento') + row.amount > invoice.amount) {
        return notice('O pagamento deve estar associado a uma fatura e não pode ultrapassar o saldo.');
      }
    }
    const submit = form.querySelector('[type=submit]');
    submit.disabled = true;
    try {
      await putDocFile(row);
      form.hidden = true;
      await refresh();
      notice('Registo guardado.');
    } catch (error) {
      notice(form.hidden ? 'Registo guardado. Reabra o separador para atualizar a consulta.' :
        'Não foi possível guardar o registo neste navegador.');
    } finally {
      submit.disabled = false;
    }
  });
  byId('New').addEventListener('click', () => openForm());
  byId('NewCompany').addEventListener('click', () => {
    form.hidden = true;
    assetForm.hidden = true;
    companyForm.reset();
    companyForm.hidden = false;
    companyForm.elements.company.focus();
  });
  byId('CompanyCancel').addEventListener('click', () => { companyForm.hidden = true; });
  companyForm.addEventListener('submit', event => {
    event.preventDefault();
    const name = companyForm.elements.company.value.trim();
    if (!name) return notice('Indique o nome da empresa.');
    const existing = loadCompanies();
    const key = portfolioKey(name);
    if (portfolioCompanies.has(key) || existing.some(company => portfolioKey(company) === key)) {
      return notice('Já existe uma empresa com esse nome.');
    }
    try {
      localStorage.setItem(companyStorageKey,JSON.stringify([...existing,name]));
    } catch (error) {
      return notice('Não foi possível guardar a empresa neste navegador.');
    }
    portfolioCompanies.set(key,name);
    companyForm.hidden = true;
    chooseView('company');
    firm.value = key;
    render();
    notice('Empresa guardada. Clique em Novo imóvel para adicionar o primeiro imóvel.');
  });
  byId('NewAsset').addEventListener('click', () => openAssetForm());
  byId('AssignAsset').addEventListener('click', () => openAssetForm(imported.properties.find(item => item.ref === property.value)));
  byId('AssetCancel').addEventListener('click', () => { assetForm.hidden = true; });
  function chooseView(nextView) {
    view = nextView;
    firm.value = '';
    property.value = '';
    referenceSearch.value = '';
    byId('FirmField').hidden = view === 'property';
    for (const [id,mode] of [['ByCompany','company'],['ByProperty','property']]) {
      const active = view === mode;
      byId(id).classList.toggle('active',active);
      byId(id).setAttribute('aria-pressed',String(active));
    }
    render();
  }
  byId('ByCompany').addEventListener('click', () => chooseView('company'));
  byId('ByProperty').addEventListener('click', () => chooseView('property'));
  byId('Cancel').addEventListener('click', () => { form.hidden = true; });
  firm.addEventListener('change', () => { property.value = ''; referenceSearch.value = ''; render(); });
  referenceSearch.addEventListener('input', render);
  referenceSearch.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || !referenceKey(referenceSearch.value) || property.options.length !== 2) return;
    event.preventDefault();
    property.selectedIndex = 1;
    render();
  });
  property.addEventListener('change', render);
  document.querySelector('[data-tab="investimentos"]').addEventListener('click', () => {
    refresh().catch(() => notice('Não foi possível abrir os registos neste navegador.'));
  });
})();

/* Local, synchronous PDF generation: no customer data leaves the browser. */
(function (root) {
  'use strict';
  root.DTPContractPDF = function (input) {
    if (!root.jspdf) throw new Error('Generatore PDF non disponibile. Ricarica la pagina e riprova.');
    var doc = new root.jspdf.jsPDF({ unit: 'mm', format: 'a4' });
    var y = 25, bottom = 273, width = 174;
    var d = input.data, c = input.contract, D = root.DTP;
    doc.setProperties({ title: 'Prototipo dimostrativo ' + c.id, author: 'Digital Trust Platform' });

    function newPage() { doc.addPage(); y = 25; }
    function text(value, bold, size) {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size || 10);
      doc.setTextColor(15, 30, 54);
      var lines = doc.splitTextToSize(String(value), width);
      var height = (size || 10) * 0.3528 * 1.4;
      // Keep ordinary paragraphs together; very long fields split safely by line.
      if (lines.length * height < bottom - 25 && y + lines.length * height > bottom) newPage();
      lines.forEach(function (line) {
        if (y + height > bottom) newPage();
        doc.text(line, 18, y);
        y += height;
      });
      y += 2;
    }
    function heading(value) {
      if (y + 24 > bottom) newPage();
      y += 4; text(value, true, 12);
    }
    function field(label, value) { text(label + ': ' + value); }

    text('PROTOTIPO DIMOSTRATIVO - NON VALIDO LEGALMENTE', true, 12);
    text('Documento generato da un prototipo. Testo contrattuale definitivo, condizioni generali e allegati da fornire e approvare a cura di Postel. Nessuna firma, richiesta o attivazione reale.');
    text('Contratto di fornitura dei servizi Digital Trust Platform', true, 17);
    text('Riferimento ' + c.id + ' · generato il ' + c.date.toLocaleDateString('it-IT'));
    heading('1. Parti');
    text('Fornitore: Postel S.p.A. - dati societari [DA DEFINIRE].');
    field('Cliente (ragione sociale)', d.ragione);
    field('Partita IVA', 'IT' + d.piva);
    field('Sede legale', d.sede);
    field('PEC', d.pec);
    field('Codice destinatario SdI', d.sdi);
    heading('2. Legale rappresentante');
    field('Nome e cognome', d.nome + ' ' + d.cognome);
    field('Codice fiscale', d.cf);
    field('E-mail', d.email);
    field('Cellulare', d.tel);
    /* Capability con quantità stimata e scaglioni del prezzo a consumo, pacchetti attivi con lo sconto pacchetto,
       fee di attivazione e canone mensile del tenant (pieno, sconti, netto) ed eventuale codice sconto del commerciale. */
    var pr = D.quote(input.config, input.pacchetti || []);
    var VE = D.ESEMPIO;
    function range(t) { return t.to == null ? 'oltre ' + D.num(t.from - 1) : t.from === 1 ? 'fino a ' + D.num(t.to) : 'da ' + D.num(t.from) + ' a ' + D.num(t.to); }
    heading('3. Capability configurate, quantità stimate e prezzi a consumo (Allegato A)');
    pr.lines.forEach(function (line, i) {
      var s = D.byId(line.id);
      if (y + 34 > bottom) newPage();
      text((i + 1) + '. ' + line.name + (line.pacchetti.length ? ' (pacchetto ' + line.pacchetti.map(function (id) { return D.pacchettoById(id).name; }).join(', ') + ')' : ''), true);
      text('Quantità stimata annua: ' + D.num(line.qty) + ' · unità: ' + s.measure);
      text('Prezzo a consumo per scaglioni (' + VE + '): ' + s.tiers.map(function (t) { return range(t) + ': ' + D.eur(t.price) + ' per unità'; }).join(' · '));
      text('Contributo a fee di attivazione ' + D.eur(line.fee) + ' · a canone mensile ' + D.eur(line.canone));
    });
    pr.pacchetti.forEach(function (x) {
      text('Pacchetto preconfigurato attivo: ' + x.name + ' (' + x.caps.map(function (c) { return D.byId(c).name; }).join(', ') + ')', true);
    });
    if (pr.pacchetti.length) text(D.SCONTO_PACCHETTO + ' (' + VE + ') su fee e canone di ogni capability che appartiene ad almeno un pacchetto attivo, applicato una sola volta per capability.');
    heading('4. Corrispettivi, IVA esclusa');
    var sc = input.sconto > 0 ? D.scontoCodice(pr, input.sconto) : null, pct = sc ? D.num(sc.pct) + '%' : '';
    field('Fee di attivazione (una tantum)', D.eur(pr.feeListino));
    if (pr.scontoFee > 0) field(D.SCONTO_PACCHETTO + ' (' + VE + ')', '-' + D.eur(pr.scontoFee));
    if (sc) field('Codice sconto ' + pct + ', dopo lo sconto pacchetto', '-' + D.eur(sc.fee.sconto));
    field('Fee di attivazione netta', D.eur(sc ? sc.fee.netto : pr.fee));
    field('Canone mensile del tenant', D.eur(pr.canoneListino));
    if (pr.scontoCanone > 0) field(D.SCONTO_PACCHETTO + ' (' + VE + ')', '-' + D.eur(pr.scontoCanone));
    if (sc) field('Codice sconto ' + pct + ', dopo lo sconto pacchetto', '-' + D.eur(sc.canone.sconto));
    field('Canone mensile netto', D.eur(sc ? sc.canone.netto : pr.canone));
    heading('Primo pagamento (fee di attivazione e primo canone mensile), IVA esclusa: ' + D.eur(sc ? sc.primo.netto : pr.primo));
    text('L\'utilizzo delle capability è fatturato a consumo, ai prezzi degli scaglioni indicati; la quantità stimata non costituisce un limite. Fee, canone, scaglioni e sconto pacchetto sono valori d\'esempio. Ogni variazione successiva è una modifica dell\'offerta e del contratto. Modalità di fatturazione del consumo: [DA DEFINIRE].');
    heading('5. Durata');
    text('12 mesi dall\'attivazione dell\'area clienti. Rinnovo non tacito: alla scadenza, in assenza di rinnovo, l\'accesso ai servizi è disabilitato e i dati sono conservati per [DA DEFINIRE] giorni, al termine dei quali sono cancellati.');
    heading('6. Firma, verifica e attivazione');
    text('Il contratto è firmato dal legale rappresentante fuori dalla piattaforma e caricato in formato PDF o P7M. Tipo di firma ammesso: Firma elettronica qualificata (FEQ) del legale rappresentante.');
    text("Nel processo definitivo la piattaforma verifica in automatico la firma e la corrispondenza con i dati indicati. Una prima e-mail al legale rappresentante comunica l'esito della verifica e allega la prima fattura, da pagare con «Paga ora» (sistema di pagamento di Postel) oppure con bonifico, senza addebito automatico. Dopo il pagamento una seconda e-mail conferma il pagamento, allega il contratto e comunica l'attivazione dell'area clienti con i servizi; l'accesso avviene con le credenziali dell'account MyPoste Business del legale rappresentante. Questo prototipo non avvia alcuna attivazione.");
    heading('7. Condizioni generali e trattamento dei dati');
    text('[TESTO DA FORNIRE E APPROVARE A CURA DI POSTEL]');
    text('Nessuna firma acquisita. Documento esclusivamente dimostrativo.', true);

    var pages = doc.getNumberOfPages();
    for (var page = 1; page <= pages; page++) {
      doc.setPage(page);
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(86, 98, 122);
      doc.text('DIGITAL TRUST PLATFORM · PROTOTIPO DIMOSTRATIVO', 18, 13);
      doc.text(c.id + ' · Non valida legalmente', 18, 286);
      doc.text('Pagina ' + page + ' di ' + pages, 192, 286, { align: 'right' });
    }
    return doc.output('blob');
  };
})(window);

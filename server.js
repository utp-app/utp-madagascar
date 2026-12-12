const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ============ HELPERS ============
const generateCode = (prefix) => {
  const year = 3000;
  const row = db.prepare(`SELECT code FROM comptes WHERE code LIKE ? ORDER BY id DESC LIMIT 1`).get(`${prefix}-${year}-%`);
  let maxNum = 0;
  if (row) {
    const match = row.code.match(new RegExp(`^${prefix}-${year}-(\\d+)$`));
    if (match) maxNum = parseInt(match[1]);
  }
  return `${prefix}-${year}-${(maxNum + 1).toString().padStart(4, '0')}`;
};

const generateMatricule = () => {
  const year = 3000;
  const row = db.prepare(`SELECT matricule FROM stagiaires WHERE matricule LIKE ? ORDER BY id DESC LIMIT 1`).get(`UTP-${year}-%`);
  let maxNum = 0;
  if (row) {
    const match = row.matricule.match(new RegExp(`^UTP-${year}-(\\d+)$`));
    if (match) maxNum = parseInt(match[1]);
  }
  return `UTP-${year}-${(maxNum + 1).toString().padStart(4, '0')}`;
};

// ============ API : CONFIG ============
app.get('/api/config', (req, res) => {
  const config = db.prepare('SELECT * FROM config WHERE id = 1').get();
  res.json(config);
});

app.post('/api/config', (req, res) => {
  const { password, tarif_etudiant, tarif_lyceen, tarif_collegien, tarif_travailleur, tarif_livre, tarif_exam_etudiant, tarif_exam_autre, taux_horaire } = req.body;
  db.prepare(`UPDATE config SET password=?, tarif_etudiant=?, tarif_lyceen=?, tarif_collegien=?, tarif_travailleur=?, tarif_livre=?, tarif_exam_etudiant=?, tarif_exam_autre=?, taux_horaire=? WHERE id=1`)
    .run(password, tarif_etudiant, tarif_lyceen, tarif_collegien, tarif_travailleur, tarif_livre, tarif_exam_etudiant, tarif_exam_autre, taux_horaire);
  res.json({ success: true });
});

// ============ API : CENTRES ============
app.get('/api/centres', (req, res) => {
  const centres = db.prepare('SELECT * FROM centres ORDER BY nom').all();
  res.json(centres);
});

app.post('/api/centres', (req, res) => {
  const { nom, adresse } = req.body;
  try {
    db.prepare('INSERT INTO centres (nom, adresse) VALUES (?, ?)').run(nom.toUpperCase(), adresse);
    res.json({ success: true });
  } catch (e) {
    res.status(400).json({ error: 'Centre existe déjà' });
  }
});

// ============ API : COMPTES ============
app.get('/api/comptes', (req, res) => {
  const comptes = db.prepare(`SELECT c.*, ct.nom as centre_nom FROM comptes c LEFT JOIN centres ct ON c.centre_id = ct.id ORDER BY c.id DESC`).all();
  res.json(comptes);
});

app.post('/api/comptes', (req, res) => {
  const { nom, email, telephone, role, centre } = req.body;
  const code = generateCode(role === 'responsable' ? 'RESP' : role === 'direction' ? 'DIR' : role === 'rh' ? 'RH' : 'COMPTA');
  
  let centre_id = null;
  if (role === 'responsable' && centre) {
    const centreRow = db.prepare('SELECT id FROM centres WHERE nom = ?').get(centre.toUpperCase());
    if (centreRow) centre_id = centreRow.id;
  }
  
  try {
    db.prepare('INSERT INTO comptes (code, nom, email, telephone, role, centre_id) VALUES (?, ?, ?, ?, ?, ?)')
      .run(code, nom, email, telephone, role, centre_id);
    res.json({ success: true, code });
  } catch (e) {
    res.status(400).json({ error: 'Email déjà utilisé' });
  }
});

app.put('/api/comptes/:id', (req, res) => {
  const { nom, email, telephone, role, centre } = req.body;
  let centre_id = null;
  if (centre) {
    const centreRow = db.prepare('SELECT id FROM centres WHERE nom = ?').get(centre.toUpperCase());
    if (centreRow) centre_id = centreRow.id;
  }
  db.prepare('UPDATE comptes SET nom=?, email=?, telephone=?, role=?, centre_id=? WHERE id=?')
    .run(nom, email, telephone, role, centre_id, req.params.id);
  res.json({ success: true });
});

app.delete('/api/comptes/:id', (req, res) => {
  db.prepare('DELETE FROM comptes WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ============ API : CANDIDATURES ============
app.get('/api/candidatures', (req, res) => {
  const list = db.prepare('SELECT * FROM candidatures ORDER BY id DESC').all();
  res.json(list);
});

app.post('/api/candidatures', (req, res) => {
  const { nom, prenoms, telephone, email, role, centre, experience, motivation } = req.body;
  db.prepare('INSERT INTO candidatures (nom, prenoms, telephone, email, role, centre, experience, motivation) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(nom, prenoms, telephone, email, role, centre, experience, motivation);
  res.json({ success: true });
});

app.post('/api/candidatures/:id/approve', (req, res) => {
  const cand = db.prepare('SELECT * FROM candidatures WHERE id = ?').get(req.params.id);
  if (!cand) return res.status(404).json({ error: 'Non trouvé' });
  
  const code = generateCode(cand.role === 'responsable' ? 'RESP' : cand.role === 'direction' ? 'DIR' : cand.role === 'rh' ? 'RH' : 'COMPTA');
  
  let centre_id = null;
  if (cand.role === 'responsable' && cand.centre) {
    const centreRow = db.prepare('SELECT id FROM centres WHERE nom = ?').get(cand.centre.toUpperCase());
    if (centreRow) centre_id = centreRow.id;
  }
  
  db.prepare('INSERT INTO comptes (code, nom, email, telephone, role, centre_id) VALUES (?, ?, ?, ?, ?, ?)')
    .run(code, `${cand.nom} ${cand.prenoms}`, cand.email, cand.telephone, cand.role, centre_id);
  
  db.prepare('UPDATE candidatures SET status = ?, code = ?, date_validation = ? WHERE id = ?')
    .run('approved', code, new Date().toISOString(), req.params.id);
  
  res.json({ success: true, code });
});

app.post('/api/candidatures/:id/reject', (req, res) => {
  db.prepare('UPDATE candidatures SET status = ? WHERE id = ?').run('rejected', req.params.id);
  res.json({ success: true });
});

app.delete('/api/candidatures/:id', (req, res) => {
  db.prepare('DELETE FROM candidatures WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ============ API : STAGIAIRES ============
app.get('/api/stagiaires', (req, res) => {
  const list = db.prepare(`SELECT s.*, c.nom as centre_nom FROM stagiaires s LEFT JOIN centres c ON s.centre_id = c.id ORDER BY s.id DESC`).all();
  res.json(list);
});

app.post('/api/stagiaires', (req, res) => {
  const data = req.body;
  const matricule = data.is_reinscription ? data.matricule : generateMatricule();
  
  let centreRow = db.prepare('SELECT id FROM centres WHERE nom = ?').get(data.centre.toUpperCase());
  if (!centreRow) {
    db.prepare('INSERT INTO centres (nom) VALUES (?)').run(data.centre.toUpperCase());
    centreRow = db.prepare('SELECT id FROM centres WHERE nom = ?').get(data.centre.toUpperCase());
  }
  
  try {
    if (data.is_reinscription) {
      db.prepare(`UPDATE stagiaires SET nom=?, prenoms=?, date_naissance=?, telephone=?, email=?, statut=?, photo=?, centre_id=?, matiere=?, niveau=?, date_entree=?, date_fin=?, adresse=?, tarif_formation=?, tarif_livre=?, tarif_exam=?, is_reinscription=1, date_inscription=? WHERE matricule=?`)
        .run(data.nom, data.prenoms, data.date_naissance, data.telephone, data.email, data.statut, data.photo || '', centreRow.id, data.matiere, data.niveau, data.date_entree, data.date_fin, data.adresse, data.tarif_formation, data.tarif_livre, data.tarif_exam, new Date().toISOString(), matricule);
    } else {
      db.prepare(`INSERT INTO stagiaires (matricule, nom, prenoms, date_naissance, telephone, email, statut, photo, centre_id, matiere, niveau, date_entree, date_fin, adresse, tarif_formation, tarif_livre, tarif_exam) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
        .run(matricule, data.nom, data.prenoms, data.date_naissance, data.telephone, data.email, data.statut, data.photo || '', centreRow.id, data.matiere, data.niveau, data.date_entree, data.date_fin, data.adresse, data.tarif_formation, data.tarif_livre, data.tarif_exam);
    }
    res.json({ success: true, matricule });
  } catch (e) {
    res.status(400).json({ error: e.message });
  }
});

app.put('/api/stagiaires/:matricule/validate', (req, res) => {
  db.prepare('UPDATE stagiaires SET status = ? WHERE matricule = ?').run('paid', req.params.matricule);
  res.json({ success: true });
});

app.delete('/api/stagiaires/:matricule', (req, res) => {
  db.prepare('DELETE FROM stagiaires WHERE matricule = ?').run(req.params.matricule);
  res.json({ success: true });
});

// ============ API : PAIEMENTS ============
app.get('/api/paiements/:stagiaire_id', (req, res) => {
  const list = db.prepare('SELECT * FROM paiements WHERE stagiaire_id = ? ORDER BY date_paiement DESC').all(req.params.stagiaire_id);
  res.json(list);
});

app.post('/api/paiements', (req, res) => {
  const { stagiaire_id, montant, type, note } = req.body;
  db.prepare('INSERT INTO paiements (stagiaire_id, montant, type, note) VALUES (?, ?, ?, ?)').run(stagiaire_id, montant, type, note);
  res.json({ success: true });
});

// ============ API : CERTIFICATS ============
app.get('/api/certificats', (req, res) => {
  const list = db.prepare(`SELECT cert.*, s.matricule, s.nom, s.prenoms, c.nom as centre_nom FROM certificats cert LEFT JOIN stagiaires s ON cert.stagiaire_id = s.id LEFT JOIN centres c ON s.centre_id = c.id ORDER BY cert.id DESC`).all();
  res.json(list);
});

app.post('/api/certificats', (req, res) => {
  const { stagiaire_id, grade, date_debut, date_examen } = req.body;
  db.prepare('INSERT INTO certificats (stagiaire_id, grade, date_debut, date_examen) VALUES (?, ?, ?, ?)').run(stagiaire_id, grade, date_debut, date_examen);
  db.prepare('UPDATE stagiaires SET status = ? WHERE id = ?').run('certified', stagiaire_id);
  res.json({ success: true });
});

// ============ API : POINTAGES ============
app.get('/api/pointages', (req, res) => {
  const list = db.prepare('SELECT * FROM pointages ORDER BY date DESC').all();
  res.json(list);
});

app.post('/api/pointages', (req, res) => {
  const { formateur, date, heures, matiere, centre_id } = req.body;
  const taux_horaire = db.prepare('SELECT taux_horaire FROM config WHERE id = 1').get().taux_horaire;
  db.prepare('INSERT INTO pointages (formateur, date, heures, matiere, centre_id, taux_horaire, total) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .run(formateur, date, heures, matiere, centre_id, taux_horaire, heures * taux_horaire);
  res.json({ success: true });
});

// ============ API : COMMANDES LIVRES ============
app.get('/api/commandes', (req, res) => {
  const list = db.prepare(`SELECT cmd.*, c.nom as centre_nom FROM commandes_livres cmd LEFT JOIN centres c ON cmd.centre_id = c.id ORDER BY cmd.id DESC`).all();
  res.json(list);
});

app.post('/api/commandes', (req, res) => {
  const { centre_id, nombre_livres, montant_total } = req.body;
  db.prepare('INSERT INTO commandes_livres (centre_id, nombre_livres, montant_total) VALUES (?, ?, ?)').run(centre_id, nombre_livres, montant_total);
  res.json({ success: true });
});

// ============ API : EXAMENS ============
app.get('/api/examens', (req, res) => {
  const list = db.prepare(`SELECT ex.*, c.nom as centre_nom FROM examens ex LEFT JOIN centres c ON ex.centre_id = c.id ORDER BY ex.date_examen DESC`).all();
  res.json(list);
});

app.post('/api/examens', (req, res) => {
  const { centre_id, matiere_niveau, date_examen } = req.body;
  db.prepare('INSERT INTO examens (centre_id, matiere_niveau, date_examen) VALUES (?, ?, ?)').run(centre_id, matiere_niveau, date_examen);
  res.json({ success: true });
});

// ============ API : TRANSACTIONS ============
app.get('/api/transactions', (req, res) => {
  const list = db.prepare('SELECT * FROM transactions ORDER BY date_transaction DESC').all();
  res.json(list);
});

app.post('/api/transactions', (req, res) => {
  const { type, montant, description, centre_id } = req.body;
  db.prepare('INSERT INTO transactions (type, montant, description, centre_id) VALUES (?, ?, ?, ?)').run(type, montant, description, centre_id);
  res.json({ success: true });
});

app.delete('/api/transactions/:id', (req, res) => {
  db.prepare('DELETE FROM transactions WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ============ API : STATISTIQUES ============
app.get('/api/stats', (req, res) => {
  const stagiaires = db.prepare('SELECT * FROM stagiaires').all();
  const comptes = db.prepare('SELECT * FROM comptes').all();
  const candidatures = db.prepare('SELECT * FROM candidatures').all();
  const paiements = db.prepare('SELECT SUM(montant) as total FROM paiements').get();
  
  res.json({
    stagiaires: stagiaires.length,
    comptes: comptes.length,
    candidatures: candidatures.length,
    total_recettes: paiements.total || 0,
    par_matiere: {
      FR: stagiaires.filter(s => s.matiere === 'FR').length,
      EN: stagiaires.filter(s => s.matiere === 'EN').length,
      ALL: stagiaires.filter(s => s.matiere === 'ALL').length,
      CHN: stagiaires.filter(s => s.matiere === 'CHN').length
    },
    par_statut: {
      paid: stagiaires.filter(s => s.status === 'paid' || s.status === 'certified').length,
      pending: stagiaires.filter(s => s.status === 'pending').length
    }
  });
});

// ============ SERVIR LE FRONTEND ============
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`✅ Serveur UTP Madagascar démarré sur http://localhost:${PORT}`);
  console.log(`📊 Base de données : ${DB_PATH}`);
});

const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = path.join(__dirname, 'utp.db');
const db = new Database(DB_PATH);

// Activer les clés étrangères
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Création des tables
db.exec(`
  CREATE TABLE IF NOT EXISTS config (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    password TEXT DEFAULT 'admin123',
    tarif_etudiant INTEGER DEFAULT 50000,
    tarif_lyceen INTEGER DEFAULT 45000,
    tarif_collegien INTEGER DEFAULT 40000,
    tarif_travailleur INTEGER DEFAULT 100000,
    tarif_livre INTEGER DEFAULT 15000,
    tarif_exam_etudiant INTEGER DEFAULT 10000,
    tarif_exam_autre INTEGER DEFAULT 15000,
    taux_horaire INTEGER DEFAULT 5000
  );

  CREATE TABLE IF NOT EXISTS centres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT UNIQUE NOT NULL,
    adresse TEXT,
    date_creation TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS comptes (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    code TEXT UNIQUE NOT NULL,
    nom TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    telephone TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin', 'responsable', 'direction', 'rh', 'comptabilite')),
    centre_id INTEGER,
    status TEXT DEFAULT 'active',
    date_creation TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (centre_id) REFERENCES centres(id)
  );

  CREATE TABLE IF NOT EXISTS candidatures (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nom TEXT NOT NULL,
    prenoms TEXT NOT NULL,
    telephone TEXT NOT NULL,
    email TEXT NOT NULL,
    role TEXT NOT NULL,
    centre TEXT,
    experience TEXT,
    motivation TEXT,
    status TEXT DEFAULT 'pending',
    code TEXT,
    date_candidature TEXT DEFAULT (datetime('now')),
    date_validation TEXT
  );

  CREATE TABLE IF NOT EXISTS stagiaires (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    matricule TEXT UNIQUE NOT NULL,
    nom TEXT NOT NULL,
    prenoms TEXT NOT NULL,
    date_naissance TEXT,
    telephone TEXT NOT NULL,
    email TEXT,
    statut TEXT NOT NULL,
    photo TEXT,
    centre_id INTEGER NOT NULL,
    matiere TEXT NOT NULL CHECK (matiere IN ('FR', 'EN', 'ALL', 'CHN')),
    niveau TEXT NOT NULL,
    date_entree TEXT,
    date_fin TEXT,
    adresse TEXT,
    tarif_formation INTEGER DEFAULT 0,
    tarif_livre INTEGER DEFAULT 0,
    tarif_exam INTEGER DEFAULT 0,
    status TEXT DEFAULT 'pending',
    is_reinscription INTEGER DEFAULT 0,
    date_inscription TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (centre_id) REFERENCES centres(id)
  );

  CREATE TABLE IF NOT EXISTS paiements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stagiaire_id INTEGER NOT NULL,
    montant INTEGER NOT NULL,
    type TEXT DEFAULT 'formation',
    note TEXT,
    date_paiement TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (stagiaire_id) REFERENCES stagiaires(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS certificats (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    stagiaire_id INTEGER NOT NULL,
    matiere TEXT DEFAULT 'EN',
    niveau TEXT DEFAULT 'L2',
    grade TEXT NOT NULL,
    date_debut TEXT NOT NULL,
    date_examen TEXT NOT NULL,
    date_impression TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (stagiaire_id) REFERENCES stagiaires(id)
  );

  CREATE TABLE IF NOT EXISTS pointages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    formateur TEXT NOT NULL,
    date TEXT NOT NULL,
    heures REAL NOT NULL,
    matiere TEXT NOT NULL,
    centre_id INTEGER,
    taux_horaire INTEGER DEFAULT 5000,
    total INTEGER,
    date_enregistrement TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (centre_id) REFERENCES centres(id)
  );

  CREATE TABLE IF NOT EXISTS commandes_livres (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    centre_id INTEGER NOT NULL,
    nombre_livres INTEGER NOT NULL,
    montant_total INTEGER NOT NULL,
    status TEXT DEFAULT 'pending',
    date_commande TEXT DEFAULT (datetime('now')),
    date_validation TEXT,
    FOREIGN KEY (centre_id) REFERENCES centres(id)
  );

  CREATE TABLE IF NOT EXISTS examens (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    centre_id INTEGER NOT NULL,
    matiere_niveau TEXT NOT NULL,
    date_examen TEXT NOT NULL,
    status TEXT DEFAULT 'proposed',
    date_proposition TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (centre_id) REFERENCES centres(id)
  );

  CREATE TABLE IF NOT EXISTS transactions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    type TEXT NOT NULL,
    montant INTEGER NOT NULL,
    description TEXT,
    centre_id INTEGER,
    date_transaction TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (centre_id) REFERENCES centres(id)
  );
`);

// Insérer la config par défaut si elle n'existe pas
const configExists = db.prepare('SELECT id FROM config WHERE id = 1').get();
if (!configExists) {
  db.prepare(`INSERT INTO config (id) VALUES (1)`).run();
}

// Insérer les centres par défaut
const centresDefaut = ['MAHITSY', 'ANOSIZATO'];
const insertCentre = db.prepare('INSERT OR IGNORE INTO centres (nom) VALUES (?)');
centresDefaut.forEach(c => insertCentre.run(c));

module.exports = db;

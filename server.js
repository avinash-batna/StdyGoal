const express = require('express');
const admin = require('firebase-admin');
const bcrypt = require('bcryptjs');
const session = require('express-session');
const bodyParser = require('body-parser');
const path = require('path');

const app = express();

const serviceAccount = require("./serviceAccountKey.json");

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});

const db = admin.firestore();

app.set('view engine', 'ejs');
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));
app.use(session({
  secret: 'studygoal_secret_key',
  resave: false,
  saveUninitialized: true
}));

app.get('/', (req, res) => res.redirect('/login'));

app.get('/signup', (req, res) => res.render('signup', { error: null }));

app.get('/login', (req, res) => res.render('login', { error: null }));

app.post('/signup', async (req, res) => {
  const { fullname, email, password } = req.body;

  try {
    const userRef = db.collection('users').doc(email);
    const doc = await userRef.get();

    if (doc.exists) {
      return res.render('signup', { error: 'Email already registered!' });
    }

    const hashedPassword = await bcrypt.hash(password, 10);

    await userRef.set({
      fullname,
      email,
      password: hashedPassword,
      createdAt: new Date().toISOString()
    });

    res.redirect('/login');
  } catch (err) {
    console.error(err);
    res.status(500).send("Error creating account");
  }
});

app.post('/login', async (req, res) => {
  const { email, password } = req.body;

  try {
    const userRef = db.collection('users').doc(email);
    const doc = await userRef.get();

    if (!doc.exists) {
      return res.render('login', { error: 'User not found!' });
    }

    const userData = doc.data();
    
    const isMatch = await bcrypt.compare(password, userData.password);

    if (isMatch) {
      req.session.user = userData;
      res.redirect('/dashboard');
    } else {
      res.render('login', { error: 'Invalid password!' });
    }
  } catch (err) {
    console.error(err);
    res.status(500).send("Login error");
  }
});

app.get('/dashboard', async (req, res) => {
  if (!req.session.user) return res.redirect('/login');

  try {
    const goalsSnapshot = await db.collection('users')
      .doc(req.session.user.email)
      .collection('goals')
      .orderBy('createdAt', 'desc')
      .get();

    const goals = [];
    goalsSnapshot.forEach(doc => {
      goals.push({ id: doc.id, ...doc.data() });
    });

    res.render('dashboard', { user: req.session.user, goals: goals });
  } catch (err) {
    console.error(err);
    res.render('dashboard', { user: req.session.user, goals: [] });
  }
});

app.post('/add-goal', async (req, res) => {
  if (!req.session.user) return res.redirect('/login');
  
  const goalText = req.body.goal;
  const userEmail = req.session.user.email;

  try {
    await db.collection('users').doc(userEmail).collection('goals').add({
      text: goalText,
      createdAt: new Date().toISOString()
    });
    res.redirect('/dashboard');
  } catch (err) {
    res.status(500).send("Error adding goal");
  }
});

app.post('/delete-goal', async (req, res) => {
  if (!req.session.user) return res.redirect('/login');

  const goalId = req.body.goalId;
  const userEmail = req.session.user.email;

  try {
    await db.collection('users').doc(userEmail).collection('goals').doc(goalId).delete();
    res.redirect('/dashboard');
  } catch (err) {
    res.status(500).send("Error deleting goal");
  }
});

app.get('/logout', (req, res) => {
  req.session.destroy();
  res.redirect('/login');
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
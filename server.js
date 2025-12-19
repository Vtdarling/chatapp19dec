const express = require('express');
const mongoose = require('mongoose');
const bodyParser = require('body-parser');
const cors = require('cors');
const app = express();

app.set('view engine', 'ejs');
app.use(express.static('public'));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(bodyParser.json());
app.use(cors());

// --- DATABASE CONNECTION ---
// Added 'teenchat' database name to your string
const dbURI = "mongodb+srv://720723110121_db_user:Darling12006@cluster1.czrih8s.mongodb.net/teenchat?appName=Cluster1";

mongoose.connect(dbURI)
    .then(() => console.log('✅ Connected to MongoDB Atlas'))
    .catch(err => console.log('❌ DB Error:', err));

const UserSchema = new mongoose.Schema({
    nickname: String,
    password: String,
    likedBy: [String], // Who liked me
    matches: [String], // Who I matched with
    messages: [{
        from: String,
        to: String,
        text: String,
        timestamp: { type: Date, default: Date.now }
    }]
});
const User = mongoose.model('User', UserSchema);

// --- ROUTES ---

app.get('/', (req, res) => res.render('login', { error: null }));

app.post('/dashboard', async (req, res) => {
    const { nickname, password } = req.body;
    if(!nickname || !password) return res.redirect('/');

    let user = await User.findOne({ nickname });

    if (user) {
        if (user.password !== password) return res.render('login', { error: "❌ Incorrect Password" });
    } else {
        user = new User({ nickname, password, likedBy: [], matches: [] });
        await user.save();
    }

    // 1. Explore: Not matched, not liked by me, not me
    const usersToSwipe = await User.find({
        nickname: { $ne: nickname, $nin: user.matches }, // Not matched
        likedBy: { $ne: nickname } // Not already liked by me
    });

    // 2. Sent Likes: I liked them, but not matched yet
    const sentLikes = await User.find({
        likedBy: nickname,
        matches: { $ne: nickname }
    });

    // 3. Received Likes: They liked me, I haven't liked back (Not in matches)
    // Their name is in MY 'likedBy' array, but NOT in MY 'matches' array
    const receivedLikes = await User.find({
        nickname: { $in: user.likedBy, $nin: user.matches }
    });

    res.render('dashboard', { 
        myNickname: user.nickname, 
        usersToSwipe, 
        myMatches: user.matches,
        sentLikes,
        receivedLikes
    });
});

app.post('/api/like', async (req, res) => {
    const { myNickname, targetNickname } = req.body;
    const me = await User.findOne({ nickname: myNickname });
    const targetUser = await User.findOne({ nickname: targetNickname });

    if (!targetUser || !me) return res.json({ success: false });

    // Check Mutual Match
    if (me.likedBy.includes(targetNickname)) {
        me.matches.push(targetNickname);
        targetUser.matches.push(myNickname);
        
        // Clean up arrays
        me.likedBy = me.likedBy.filter(n => n !== targetNickname);
        // We don't remove from targetUser.likedBy because I just liked them now
        
        await me.save();
        await targetUser.save();
        return res.json({ matched: true, target: targetNickname });
    } else {
        // Normal Like
        if (!targetUser.likedBy.includes(myNickname)) {
            targetUser.likedBy.push(myNickname);
            await targetUser.save();
        }
        return res.json({ matched: false, target: targetNickname });
    }
});

// --- AUTO-REFRESH API (FETCHES EVERYTHING) ---
app.get('/api/updates/:nickname', async (req, res) => {
    const { nickname } = req.params;
    const user = await User.findOne({ nickname });
    if(!user) return res.json({});

    // 1. Sent Likes
    const sentLikes = await User.find({
        likedBy: nickname,
        matches: { $ne: nickname }
    });

    // 2. Received Likes
    const receivedLikes = await User.find({
        nickname: { $in: user.likedBy, $nin: user.matches }
    });

    // 3. New People (Explore)
    const newPeople = await User.find({
        nickname: { $ne: nickname, $nin: user.matches },
        likedBy: { $ne: nickname }
    });

    res.json({ 
        matches: user.matches,
        sentLikes: sentLikes.map(u => u.nickname),
        receivedLikes: receivedLikes.map(u => u.nickname),
        newPeople: newPeople
    });
});

// Chat Routes
app.post('/api/message', async (req, res) => {
    const { from, to, text } = req.body;
    await User.updateMany(
        { nickname: { $in: [from, to] } },
        { $push: { messages: { from, to, text } } }
    );
    res.json({ success: true });
});

app.get('/api/messages/:user1/:user2', async (req, res) => {
    const user = await User.findOne({ nickname: req.params.user1 });
    if(!user) return res.json([]);
    const chat = user.messages.filter(m => 
        (m.from === req.params.user1 && m.to === req.params.user2) ||
        (m.from === req.params.user2 && m.to === req.params.user1)
    );
    res.json(chat);
});

app.listen(3000, () => console.log('🚀 Server running on http://localhost:3000'));
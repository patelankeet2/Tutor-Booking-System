var express = require('express'); // Import Express.js
var app = express(); // Initializing Express
var session = require('express-session'); // Import express session
var conn = require('./dbConfig'); // Import database


app.set('view engine','ejs'); // Setting EJS as the template engine
app.use(session({
   secret: 'yoursecret',
   resave: true,
   saveUninitialized: true
}));

// Serving static files (e.g., CSS, JS) from the 'public' directory
app.use('/public', express.static('public'));

app.use(express.json());
app.use(express.urlencoded({ extended: true}));

// Route to render the homepage
app.get('/', function (req, res){
 res.render("home");
 });

 // Route to render the login page
 app.get('/login', function(req, res) {
   res.render('login.ejs');
 });

 var bcrypt = require('bcrypt'); // Import bcrypt for hashing passwords

 // Route to render the registration page
 app.get('/register', function(req, res) {
   res.render('register');
});

// POST route for register a new user
app.post('/register', function(req, res) {
   let name = req.body.name;
   let password = req.body.password;
   let access = req.body.access;

   // Hash the password before storing it
   bcrypt.hash(password, 10, function(err, hash) {
       if (err) throw err;

       // Insert user into the database
       let sql = `INSERT INTO users (name, password, access) VALUES (?, ?, ?)`;
       conn.query(sql, [name, hash, access], function(error, results, fields) {
           if (error) throw error;
           res.redirect('/login'); // Redirect to login page after successful registration
       });
   });
});

// POST route for authenticating a user
app.post('/auth', function(req, res) {
   let name = req.body.name;
   let password = req.body.password;

   if (name && password) {
       conn.query('SELECT * FROM users WHERE name = ?', [name], function(error, results, fields) {
           if (error) throw error;

           if (results.length > 0) {
               // Compare the entered password with the hashed password
               bcrypt.compare(password, results[0].password, function(err, result) {
                   if (result === true) {
                       // Password matches; set session variables
                       req.session.loggedin = true;
                       req.session.user =  {
                        id: results[0].id,
                        name: results[0].name,
                        access: results[0].access
                       };

                       // Redirect users based on access level
                       if (results[0].access === "tutor") {
                           res.redirect('/tutor');
                       } else if (results[0].access === "student") {
                           res.redirect('/student');
                       } else {
                           res.redirect('/admin');
                       }
                   } else {
                    res.status(401).render('login', { error: 'Incorrect Username and/or Password!' });
                   }
               });
           } else {
            res.status(401).render('login', { error: 'Incorrect Username and/or Password!' });
           }
       });
   } else {
       res.status(401).render('login', { error: 'Incorrect Username and/or Password!' });
   }
});

function isAuthenticated(req, res, next) {
    if (req.session && req.session.user) {
        next();  // User is authenticated, proceed to the next function
    } else {
        res.redirect('/login');  // Redirect to login page if not authenticated
    }
}


// GET route for viewing student bookings
app.get('/myBookings', isAuthenticated, function(req, res) {
    if (req.session.user.access === 'student') {
        const sql = `
            SELECT b.*, 
                   t.name AS tutor_name, 
                   c.name AS course_name,
                   c.level AS course_level
            FROM bookings b
            JOIN users t ON b.tutor_id = t.id
            JOIN courses c ON b.course_id = c.id
            WHERE b.student_id = ?`;

        conn.query(sql, [req.session.user.id], function(err, results) {
            if (err) throw err;
            res.render('myBookings', { bookings: results });
        });
    } else {
        res.redirect('/login');
    }
});


// POST route for canceling or rescheduling a booking




// POST route to handle availability submission
app.post('/manage', function (req, res) {
    const { course_id, available_date, start_time, end_time } = req.body;
    const sql = `INSERT INTO availability (tutor_id, course_id, available_date, start_time, end_time) 
                 VALUES (?, ?, ?, ?, ?)`;
    
    conn.query(sql, [req.session.user.id, course_id, available_date, start_time, end_time], function (err, results) {
        if (err) throw err;
        res.redirect('/manage');
    });
});

// GET route for managing availability
app.get('/manage', isAuthenticated, function (req, res) {
    if (req.session.user && req.session.user.access === 'tutor') {
        const coursesSql = `SELECT * FROM courses`;
        const availabilitySql = `SELECT a.*, 
                                        c.name AS course_name, 
                                        c.level AS course_level
                                 FROM availability a 
                                 JOIN courses c ON a.course_id = c.id 
                                 WHERE a.tutor_id = ?`;
        
        conn.query(coursesSql, function (err, courses) {
            if (err) throw err;
            conn.query(availabilitySql, [req.session.user.id], function (err, availability) {
                if (err) throw err;
                res.render('manage', { courses: courses, availability: availability });
            });
        });
    } else {
        res.send('Unauthorized access');
    }
});



// GET route for booking page
app.get('/booking', isAuthenticated, function (req, res) {
    if (req.session.user && req.session.user.access === 'student') {
        const coursesSql = `SELECT * FROM courses`;

        conn.query(coursesSql, function (err, courses) {
            if (err) {
                console.error('Error fetching courses:', err);
                return res.status(500).send('Server error');
            }

            // Render the booking page with courses and an empty availability list
            res.render('booking', { courses: courses, availability: [] });
        });
    } else {
        res.redirect('/login');
    }
});


// GET route to fetch available tutors based on selected course
app.get('/getTutors', isAuthenticated, function (req, res) {
    const courseId = req.query.course_id;

    if (req.session.user && req.session.user.access === 'student') {
        const sql = `
            SELECT a.*, 
                   u.id AS tutor_id, 
                   u.name AS tutor_name, 
                   a.available_date, 
                   a.start_time, 
                   a.end_time
            FROM availability a 
            JOIN users u ON a.tutor_id = u.id
            WHERE a.course_id = ?`;

        conn.query(sql, [courseId], function (err, results) {
            if (err) {
                console.error('Error fetching tutors:', err);
                return res.status(500).send('Server error');
            }

            // Return the tutor availability results as JSON
            res.json(results);
        });
    } else {
        res.redirect('/login');
    }
});


// POST route for booking a tutor
app.post('/booking', isAuthenticated, function (req, res) {
    const { tutor_id, course_id, booking_date, start_time, end_time, message } = req.body;

    // Ensure all required fields are present
    if (!tutor_id || !course_id || !booking_date || !start_time || !end_time || !message) {
        return res.status(400).send('Missing required fields');
    }

    const sql = `INSERT INTO bookings (student_id, tutor_id, course_id, booking_date, start_time, end_time, message) 
                 VALUES (?, ?, ?, ?, ?, ?, ?)`;
    
    conn.query(sql, [req.session.user.id, tutor_id, course_id, booking_date, start_time, end_time, message], function (err, results) {
        if (err) {
            console.error('Error inserting booking:', err);
            return res.status(500).send('Server error');
        }

        // Redirect back to the booking page or success page after booking
        res.redirect('/booking');
    });
});






// Route for admin to manage users
app.get('/manageUsers', isAuthenticated, function(req, res) {
    if (req.session.user.access === 'admin') {
        let sql = 'SELECT * FROM users';
        conn.query(sql, function(err, results) {
            if (err) throw err;
            res.render('manageUsers', { users: results }); // Pass users data to EJS
        });
    } else {
        res.send('Unauthorized access');
    }
});


// Route for admin to delete a user
app.post('/deleteUser/:id', isAuthenticated, function(req, res) {
    if (req.session.user.access === 'admin') {
        let sql = 'DELETE FROM users WHERE id = ?';
        conn.query(sql, [req.params.id], function(err, results) {
            if (err) throw err;
            res.redirect('/manageUsers');
        });
    } else {
        res.send('Unauthorized access');
    }
});

// Route for admin to manage all bookings
app.get('/manageBookings', isAuthenticated, function(req, res) {
    if (req.session.user.access === 'admin') {
        // Updated SQL query to include course name and level
        let sql = `
            SELECT b.*, 
                   s.name AS student_name, 
                   t.name AS tutor_name, 
                   c.name AS course_name,
                   c.level AS course_level
            FROM bookings b
            JOIN users s ON b.student_id = s.id
            JOIN users t ON b.tutor_id = t.id
            JOIN courses c ON b.course_id = c.id`;

        conn.query(sql, function(err, results) {
            if (err) throw err;
            
            // Convert booking_date to a JavaScript Date object
            results.forEach(function(item) {
                item.booking_date = new Date(item.booking_date);
            });
            
            // Render the manageBookings view with the bookings data
            res.render('manageBookings', { bookings: results });
        });
    } else {
        res.send('Unauthorized access');
    }
});

// Route for admin to delete a booking
app.post('/deleteBooking/:id', isAuthenticated, function(req, res) {
    if (req.session.user.access === 'admin') {
        let sql = 'DELETE FROM bookings WHERE id = ?';
        conn.query(sql, [req.params.id], function(err, results) {
            if (err) throw err;
            res.redirect('/manageBookings');
        });
    } else {
        res.send('Unauthorized access');
    }
});



// Route for tutors to view their bookings
app.get('/tutorBookings', isAuthenticated, function (req, res) {
    if (req.session.user && req.session.user.access === 'tutor') {
        const sql = `
            SELECT b.*, 
                   s.name AS student_name, 
                   c.name AS course_name,
                   c.level AS course_level,  -- Include the level of the course
                   b.booking_date, 
                   b.start_time, 
                   b.end_time, 
                   b.message
            FROM bookings b
            JOIN users s ON b.student_id = s.id
            JOIN courses c ON b.course_id = c.id
            WHERE b.tutor_id = ?`;

        conn.query(sql, [req.session.user.id], function (err, results) {
            if (err) throw err;
            
            // Render the tutorBookings view with the bookings data
            res.render('tutorBookings', { bookings: results });
        });
    } else {
        res.send('Unauthorized access');
    }
});


 // Acessible only to tutors
 app.get('/tutor', function (req, res, next) {
   if (req.session.loggedin && req.session.user.access === 'tutor') {
      res.render('tutor', { tutorName: req.session.user.name } );
   }
   else {
      res.send('Please login to view this page!');
   }
 }); 

// Acessible only to students
app.get('/student', isAuthenticated, function (req, res, next) {
    if (req.session.loggedin && req.session.user.access === 'student') {
        // Pass the student's name to the EJS template
        res.render('student', { studentName: req.session.user.name });
    } else {
        res.send('Please login to view this page!');
    }
});

 // Accessible only to admin
 app.get('/admin', function (req, res, next) {
   if (req.session.loggedin && req.session.user.access === 'admin') {
      res.render('admin', { adminName: req.session.user.name } );
   }
   else {
      res.send('Please login to view this page!');
   }
 }); 


// Route to logout the user and destroy the session
app.get('/logout',(req,res) => {
   req.session.destroy();
   res.redirect('/'); // Redirect to home page
});

// Start the server on port 3000
app.listen(3000);
console.log('Node app is running on port 3000');

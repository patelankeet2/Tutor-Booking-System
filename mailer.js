const nodemailer = require('nodemailer');

// Configure the transporter
const transporter = nodemailer.createTransport({
    secure:true,
    host:'smtp.gmail.com',
    port: 465,
    auth: {
        user: 'prabhjotsingh7679@gmail.com', // Your email address
        pass: ''   // Your email password
    }
});

function sendMail(to,sub,msg){
    transporter.sendMail({
        to:to,
        subject:sub,
        html:msg
    });
}
sendEmail = ("Patelankeet2@gmail.com","this is subject","this is the body");
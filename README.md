# 💬 ChatSpark

A modern real-time chat application built with **PHP** and **JavaScript**.

![ChatSpark](https://img.shields.io/badge/ChatSpark-v1.0-e63946?style=for-the-badge)
![PHP](https://img.shields.io/badge/PHP-8.0+-777BB4?style=for-the-badge&logo=php&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-F7DF1E?style=for-the-badge&logo=javascript&logoColor=black)

## 🚀 Features

- **Real-time messaging** with polling-based updates
- **Multiple chat rooms** (General, Tech, Random, Support)
- **User avatars** with auto-generated initials
- **Message reactions** (👍 ❤️ 😂 😮 🎉)
- **Typing indicators** with animated dots
- **Online user list** with presence tracking
- **Message timestamps** with smart formatting
- **Emoji picker** integration
- **Image/file sharing** via URL
- **Sound notifications** for new messages
- **Dark theme** with premium glassmorphism UI
- **Fully responsive** for mobile and desktop

## 📁 Project Structure

```
ChatSpark/
├── api/
│   ├── chat.php           # Chat API (messages, rooms, users)
│   └── data/
│       └── messages.json  # Message storage
├── assets/
│   ├── css/
│   │   └── style.css      # Main stylesheet
│   └── js/
│       └── app.js         # Main JavaScript application
├── index.html             # Main entry point
└── README.md
```

## 🛠️ Setup

### Prerequisites
- PHP 8.0+ installed
- A modern web browser

### Quick Start

1. Clone the repository:
   ```bash
   git clone https://github.com/yourusername/ChatSpark.git
   cd ChatSpark
   ```

2. Start the PHP development server:
   ```bash
   php -S localhost:8000
   ```

3. Open your browser and navigate to:
   ```
   http://localhost:8000
   ```

4. Enter a username and start chatting!

> **Tip:** Open multiple browser tabs to simulate multiple users chatting.

## 🎨 Design Highlights

- **Premium dark theme** with gradient accents
- **Glassmorphism** sidebar and message cards
- **Animated message bubbles** with slide-in effects
- **Typing indicator** with bouncing dots
- **Gradient user avatars** based on username
- **Smooth scroll** and transition effects
- **Custom emoji picker** overlay

## 📝 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/chat.php?action=messages&room={room}` | Get messages for a room |
| POST | `/api/chat.php?action=send` | Send a message |
| POST | `/api/chat.php?action=react` | Add reaction to message |
| GET | `/api/chat.php?action=rooms` | Get available rooms |
| POST | `/api/chat.php?action=join` | Join / register presence |
| GET | `/api/chat.php?action=online&room={room}` | Get online users |
| POST | `/api/chat.php?action=typing` | Update typing status |

## 📄 License

This project is licensed under the MIT License.

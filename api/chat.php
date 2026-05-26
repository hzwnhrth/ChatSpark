<?php

/**
 * ChatSpark - Chat API
 * 
 * Handles messaging, rooms, user presence, reactions,
 * and typing indicators via JSON file storage.
 */

header('Content-Type: application/json; charset=UTF-8');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit;
}

// Data directory
$dataDir = __DIR__ . '/data';
if (!is_dir($dataDir)) {
    mkdir($dataDir, 0755, true);
}

$messagesFile = $dataDir . '/messages.json';
$usersFile = $dataDir . '/users.json';
$typingFile = $dataDir . '/typing.json';

// Ensure files exist
foreach ([$messagesFile, $usersFile, $typingFile] as $file) {
    if (!file_exists($file)) {
        file_put_contents($file, json_encode([], JSON_PRETTY_PRINT));
    }
}

$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'];

try {
    $response = match ($action) {
        'rooms' => getRooms(),
        'messages' => getMessages($messagesFile),
        'send' => sendMessage($messagesFile),
        'react' => addReaction($messagesFile),
        'join' => joinChat($usersFile),
        'online' => getOnlineUsers($usersFile),
        'typing' => updateTyping($typingFile),
        'typing_status' => getTypingStatus($typingFile),
        default => ['success' => false, 'error' => 'Invalid action'],
    };

    echo json_encode($response, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE);

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => $e->getMessage()]);
}

// ─── Room Functions ───

function getRooms(): array
{
    $rooms = [
        ['id' => 'general', 'name' => 'General', 'icon' => '💬', 'description' => 'General discussion'],
        ['id' => 'tech', 'name' => 'Tech Talk', 'icon' => '💻', 'description' => 'Technology & coding'],
        ['id' => 'random', 'name' => 'Random', 'icon' => '🎲', 'description' => 'Off-topic fun'],
        ['id' => 'support', 'name' => 'Support', 'icon' => '🆘', 'description' => 'Help & questions'],
    ];

    return ['success' => true, 'data' => $rooms];
}

// ─── Message Functions ───

function getMessages(string $file): array
{
    $room = $_GET['room'] ?? 'general';
    $after = $_GET['after'] ?? null;

    $allMessages = readJson($file);
    $roomMessages = array_filter($allMessages, fn($m) => $m['room'] === $room);

    if ($after) {
        $roomMessages = array_filter($roomMessages, fn($m) => $m['timestamp'] > $after);
    }

    // Limit to last 100 messages
    $roomMessages = array_slice(array_values($roomMessages), -100);

    return ['success' => true, 'data' => $roomMessages, 'count' => count($roomMessages)];
}

function sendMessage(string $file): array
{
    $data = json_decode(file_get_contents('php://input'), true);

    if (empty($data['username']) || empty($data['content'])) {
        return ['success' => false, 'error' => 'Username and content are required'];
    }

    $messages = readJson($file);

    $message = [
        'id' => 'msg_' . bin2hex(random_bytes(8)),
        'room' => $data['room'] ?? 'general',
        'username' => htmlspecialchars(trim($data['username']), ENT_QUOTES, 'UTF-8'),
        'content' => htmlspecialchars(trim($data['content']), ENT_QUOTES, 'UTF-8'),
        'type' => $data['type'] ?? 'text',
        'reactions' => [],
        'timestamp' => date('c'),
        'unix_ts' => time(),
    ];

    $messages[] = $message;

    // Keep only last 500 messages per room
    $roomCounts = [];
    foreach ($messages as $m) {
        $roomCounts[$m['room']] = ($roomCounts[$m['room']] ?? 0) + 1;
    }

    foreach ($roomCounts as $room => $count) {
        if ($count > 500) {
            $roomMessages = array_filter($messages, fn($m) => $m['room'] === $room);
            $keep = array_slice($roomMessages, -500);
            $messages = array_merge(
                array_filter($messages, fn($m) => $m['room'] !== $room),
                $keep
            );
        }
    }

    writeJson($file, array_values($messages));

    return ['success' => true, 'data' => $message];
}

function addReaction(string $file): array
{
    $data = json_decode(file_get_contents('php://input'), true);

    if (empty($data['message_id']) || empty($data['emoji']) || empty($data['username'])) {
        return ['success' => false, 'error' => 'Missing required fields'];
    }

    $messages = readJson($file);

    foreach ($messages as &$msg) {
        if ($msg['id'] === $data['message_id']) {
            if (!isset($msg['reactions'])) {
                $msg['reactions'] = [];
            }

            $emoji = $data['emoji'];
            $username = $data['username'];

            // Find or create reaction entry
            $found = false;
            foreach ($msg['reactions'] as &$reaction) {
                if ($reaction['emoji'] === $emoji) {
                    if (in_array($username, $reaction['users'])) {
                        // Remove reaction (toggle)
                        $reaction['users'] = array_values(array_filter(
                            $reaction['users'],
                            fn($u) => $u !== $username
                        ));
                        $reaction['count'] = count($reaction['users']);
                    } else {
                        // Add reaction
                        $reaction['users'][] = $username;
                        $reaction['count'] = count($reaction['users']);
                    }
                    $found = true;
                    break;
                }
            }

            if (!$found) {
                $msg['reactions'][] = [
                    'emoji' => $emoji,
                    'users' => [$username],
                    'count' => 1,
                ];
            }

            // Clean up empty reactions
            $msg['reactions'] = array_values(array_filter(
                $msg['reactions'],
                fn($r) => $r['count'] > 0
            ));

            writeJson($file, $messages);
            return ['success' => true, 'data' => $msg];
        }
    }

    return ['success' => false, 'error' => 'Message not found'];
}

// ─── User Presence ───

function joinChat(string $file): array
{
    $data = json_decode(file_get_contents('php://input'), true);

    if (empty($data['username'])) {
        return ['success' => false, 'error' => 'Username is required'];
    }

    $users = readJson($file);
    $username = htmlspecialchars(trim($data['username']), ENT_QUOTES, 'UTF-8');
    $room = $data['room'] ?? 'general';

    // Update or create user entry
    $found = false;
    foreach ($users as &$user) {
        if ($user['username'] === $username) {
            $user['room'] = $room;
            $user['last_seen'] = time();
            $user['online'] = true;
            $found = true;
            break;
        }
    }

    if (!$found) {
        $users[] = [
            'username' => $username,
            'room' => $room,
            'joined_at' => date('c'),
            'last_seen' => time(),
            'online' => true,
            'color' => generateUserColor($username),
        ];
    }

    // Clean up users not seen in 60 seconds
    foreach ($users as &$user) {
        if (time() - $user['last_seen'] > 60) {
            $user['online'] = false;
        }
    }

    writeJson($file, $users);

    return ['success' => true, 'message' => 'Joined successfully'];
}

function getOnlineUsers(string $file): array
{
    $room = $_GET['room'] ?? 'general';
    $users = readJson($file);

    // Update stale users
    $changed = false;
    foreach ($users as &$user) {
        if ($user['online'] && time() - $user['last_seen'] > 60) {
            $user['online'] = false;
            $changed = true;
        }
    }
    if ($changed) writeJson($file, $users);

    $onlineUsers = array_values(array_filter($users, function ($u) use ($room) {
        return $u['online'] && $u['room'] === $room;
    }));

    return ['success' => true, 'data' => $onlineUsers, 'count' => count($onlineUsers)];
}

// ─── Typing Indicator ───

function updateTyping(string $file): array
{
    $data = json_decode(file_get_contents('php://input'), true);

    if (empty($data['username'])) {
        return ['success' => false, 'error' => 'Username is required'];
    }

    $typing = readJson($file);
    $room = $data['room'] ?? 'general';
    $isTyping = $data['typing'] ?? false;

    if ($isTyping) {
        $typing[$data['username']] = [
            'room' => $room,
            'timestamp' => time(),
        ];
    } else {
        unset($typing[$data['username']]);
    }

    // Clean up stale typing indicators (> 5 seconds old)
    foreach ($typing as $user => $info) {
        if (time() - $info['timestamp'] > 5) {
            unset($typing[$user]);
        }
    }

    writeJson($file, $typing);

    return ['success' => true];
}

function getTypingStatus(string $file): array
{
    $room = $_GET['room'] ?? 'general';
    $exclude = $_GET['exclude'] ?? '';
    $typing = readJson($file);

    $activeTyping = [];
    foreach ($typing as $user => $info) {
        if ($info['room'] === $room && $user !== $exclude && time() - $info['timestamp'] <= 5) {
            $activeTyping[] = $user;
        }
    }

    return ['success' => true, 'data' => $activeTyping];
}

// ─── Helpers ───

function readJson(string $file): array
{
    return json_decode(file_get_contents($file), true) ?? [];
}

function writeJson(string $file, array $data): void
{
    file_put_contents($file, json_encode($data, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE));
}

function generateUserColor(string $username): string
{
    $hash = crc32($username);
    $hue = abs($hash) % 360;
    return "hsl({$hue}, 70%, 60%)";
}

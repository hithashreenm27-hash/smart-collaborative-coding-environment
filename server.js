require('dotenv').config();

const { GoogleGenAI } = require('@google/genai');
const express = require('express');
const axios = require('axios');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const connectDB = require('./config/db');
const Room = require('./models/Room');

const app = express();


const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
        headers: {
            'x-goog-api-key': process.env.GEMINI_API_KEY,
        },
    },
});

const ACTIONS = require('./src/actions/Actions');

const server = http.createServer(app);

const FRONTEND_URL =
    process.env.FRONTEND_URL ||
    'http://localhost:3000';

const io = new Server(server, {
    cors: {
        origin: FRONTEND_URL,
        methods: ['GET', 'POST'],
    },
});

app.use(express.json());

app.use(
    cors({
        origin: FRONTEND_URL,
        methods: ['GET', 'POST'],
    })
);
// ==========================================================
// CREATE ROOM
// ==========================================================

app.post('/api/rooms', async (req, res) => {
    try {
        const { roomId, username } = req.body;

        if (!roomId || !username) {
            return res.status(400).json({
                success: false,
                message: 'Room ID and username are required.',
            });
        }

        const cleanRoomId = roomId.trim();
        const cleanUsername = username.trim();

        // Check if room already exists
        const existingRoom = await Room.findOne({
            roomId: cleanRoomId,
        });

        if (existingRoom) {
            return res.status(200).json({
                success: true,
                room: existingRoom,
            });
        }

        // Create new room
        const room = await Room.create({
            roomId: cleanRoomId,
            createdBy: cleanUsername,
            latestCode: '',
        });

        console.log(
            `Room created: ${cleanRoomId} by ${cleanUsername}`
        );

        return res.status(201).json({
            success: true,
            room,
        });
    } catch (error) {
        console.error(
            'Room creation error:',
            error.message
        );

        return res.status(500).json({
            success: false,
            message: 'Failed to create room.',
        });
    }
});

// ==========================================================
// SOCKET.IO + DATABASE
// ==========================================================

const userSocketMap = {};

// Stores pending database-save timers
const codeSaveTimers = {};

// Stores latest code received for each room
const latestRoomCode = {};

// ----------------------------------------------------------
// GET CONNECTED CLIENTS
// ----------------------------------------------------------

function getAllConnectedClients(roomId) {
    return Array.from(
        io.sockets.adapter.rooms.get(roomId) || []
    ).map((socketId) => {
        return {
            socketId,
            username: userSocketMap[socketId],
        };
    });
}

// ----------------------------------------------------------
// SAVE LATEST ROOM CODE
// ----------------------------------------------------------

async function saveRoomCode(roomId, code) {
    try {
        if (!roomId) {
            return;
        }

        await Room.findOneAndUpdate(
            { roomId },
            {
                $set: {
                    latestCode: code || '',
                    updatedAt: new Date(),
                },
            }
        );

        console.log(
            `Code saved for room: ${roomId}`
        );
    } catch (error) {
        console.error(
            `Failed to save code for room ${roomId}:`,
            error.message
        );
    }
}

// ----------------------------------------------------------
// SCHEDULE CODE SAVE
// ----------------------------------------------------------
//
// We do NOT write to MongoDB on every keystroke.
// Instead, we wait for 1 second after the latest change.
//
// ----------------------------------------------------------

function scheduleCodeSave(roomId, code) {
    if (!roomId) {
        return;
    }

    latestRoomCode[roomId] = code || '';

    if (codeSaveTimers[roomId]) {
        clearTimeout(codeSaveTimers[roomId]);
    }

    codeSaveTimers[roomId] = setTimeout(
        async () => {
            await saveRoomCode(
                roomId,
                latestRoomCode[roomId]
            );

            delete codeSaveTimers[roomId];
        },
        1000
    );
}

// ----------------------------------------------------------
// RECORD USER JOIN
// ----------------------------------------------------------

async function recordUserJoined(
    roomId,
    username,
    socketId
) {
    try {
        const room = await Room.findOne({
            roomId,
        });

        if (!room) {
            console.log(
                `Room ${roomId} not found while recording join.`
            );

            return;
        }

        room.participants.push({
            username,
            socketId,
            joinedAt: new Date(),
            leftAt: null,
        });

        await room.save();

        console.log(
            `${username} joined room ${roomId}`
        );
    } catch (error) {
        console.error(
            `Failed to record user join for room ${roomId}:`,
            error.message
        );
    }
}

// ----------------------------------------------------------
// RECORD USER LEAVE
// ----------------------------------------------------------

async function recordUserLeft(
    roomId,
    username,
    socketId
) {
    try {
        const room = await Room.findOne({
            roomId,
        });

        if (!room) {
            return;
        }

        // Find the latest active session
        // for this socket.
        for (
            let i = room.participants.length - 1;
            i >= 0;
            i--
        ) {
            const participant =
                room.participants[i];

            if (
                participant.socketId === socketId &&
                participant.leftAt === null
            ) {
                participant.leftAt = new Date();
                break;
            }
        }

        await room.save();

        console.log(
            `${username} left room ${roomId}`
        );
    } catch (error) {
        console.error(
            `Failed to record user leave for room ${roomId}:`,
            error.message
        );
    }
}

// ----------------------------------------------------------
// SOCKET CONNECTION
// ----------------------------------------------------------

io.on('connection', (socket) => {
    console.log(
        'socket connected',
        socket.id
    );

    // ======================================================
    // JOIN ROOM
    // ======================================================

    socket.on(
        ACTIONS.JOIN,
        async ({ roomId, username }) => {
            try {
                if (!roomId || !username) {
                    return;
                }

                const cleanRoomId =
                    roomId.trim();

                const cleanUsername =
                    username.trim();

                if (
                    !cleanRoomId ||
                    !cleanUsername
                ) {
                    return;
                }

                // Store username for this socket
                userSocketMap[socket.id] =
                    cleanUsername;

                // Join Socket.IO room
                socket.join(cleanRoomId);

                // --------------------------------------------------
                // Find room in MongoDB
                // --------------------------------------------------

                let room = await Room.findOne({
                    roomId: cleanRoomId,
                });

                // Safety fallback:
                // If the room doesn't exist in MongoDB,
                // create it.
                if (!room) {
                    room = await Room.create({
                        roomId: cleanRoomId,
                        createdBy: cleanUsername,
                        latestCode: '',
                    });

                    console.log(
                        `Room created during JOIN: ${cleanRoomId}`
                    );
                }

                // --------------------------------------------------
                // Record user joining
                // --------------------------------------------------

                await recordUserJoined(
                    cleanRoomId,
                    cleanUsername,
                    socket.id
                );
                // Refresh room data after recording the new participant
room = await Room.findOne({
    roomId: cleanRoomId,
});

                // --------------------------------------------------
                // Get connected clients
                // --------------------------------------------------
// --------------------------------------------------
// Get connected clients
// --------------------------------------------------

const clients = getAllConnectedClients(
    cleanRoomId
);

console.log(
    `Users currently in room ${cleanRoomId}:`,
    clients
);

// Send the updated user list to EVERYONE
// currently inside this room.
io.in(cleanRoomId).emit(
    ACTIONS.JOINED,
    {
        clients,
        username: cleanUsername,
        socketId: socket.id,

        // Room information
        createdBy: room.createdBy,
        participants: room.participants,
    }
);

                // --------------------------------------------------
                // Restore saved code
                // --------------------------------------------------

                if (
                    room.latestCode !== undefined &&
                    room.latestCode !== null &&
                    room.latestCode !== ''
                ) {
                    socket.emit(
                        ACTIONS.CODE_CHANGE,
                        {
                            code:
                                room.latestCode,
                        }
                    );

                    // Keep the server's latest-code cache
                    // synchronized with the database.
                    latestRoomCode[
                        cleanRoomId
                    ] = room.latestCode;
                }

                console.log(
                    `${cleanUsername} connected to room ${cleanRoomId}`
                );
            } catch (error) {
                console.error(
                    'JOIN error:',
                    error.message
                );
            }
        }
    );

    // ======================================================
    // CODE CHANGE
    // ======================================================

    socket.on(
        ACTIONS.CODE_CHANGE,
        ({ roomId, code }) => {
            if (!roomId) {
                return;
            }

            // Existing real-time synchronization
            socket
                .in(roomId)
                .emit(
                    ACTIONS.CODE_CHANGE,
                    {
                        code,
                    }
                );

            // Save latest code to MongoDB
            scheduleCodeSave(
                roomId,
                code
            );
        }
    );

    // ======================================================
    // CURSOR CHANGE
    // ======================================================

    socket.on(
        ACTIONS.CURSOR_CHANGE,
        ({ roomId, cursor }) => {
            socket
                .in(roomId)
                .emit(
                    ACTIONS.CURSOR_CHANGE,
                    {
                        socketId:
                            socket.id,
                        cursor,
                        username:
                            userSocketMap[
                                socket.id
                            ],
                    }
                );
        }
    );

    // ======================================================
    // SYNC CODE
    // ======================================================

    socket.on(
        ACTIONS.SYNC_CODE,
        ({ socketId, code }) => {
            io.to(socketId).emit(
                ACTIONS.CODE_CHANGE,
                {
                    code,
                }
            );
        }
    );

    // ======================================================
    // USER DISCONNECT
    // ======================================================
// ======================================================
// LANGUAGE CHANGE
// ======================================================

socket.on(
    'LANGUAGE_CHANGE',
    async ({ roomId, language }) => {
        try {
            if (!roomId || !language) {
                return;
            }

            await Room.findOneAndUpdate(
                { roomId },
                {
                    $set: {
                        language,
                        updatedAt: new Date(),
                    },
                }
            );

            console.log(
                `Language updated for room ${roomId}: ${language}`
            );
        } catch (error) {
            console.error(
                'Failed to update room language:',
                error.message
            );
        }
    }
);
    socket.on(
        'disconnecting',
        async () => {
            const rooms = [
                ...socket.rooms,
            ];

            const username =
                userSocketMap[
                    socket.id
                ];

            for (
                const roomId of rooms
            ) {
                // socket.id is automatically
                // present in socket.rooms.
                if (
                    roomId === socket.id
                ) {
                    continue;
                }

                // --------------------------------------------------
                // Save latest code immediately
                // before user leaves.
                // --------------------------------------------------

                if (
                    latestRoomCode[
                        roomId
                    ] !== undefined
                ) {
                    await saveRoomCode(
                        roomId,
                        latestRoomCode[
                            roomId
                        ]
                    );

                    // Cancel pending timer because
                    // we have already saved the code.
                    if (
                        codeSaveTimers[
                            roomId
                        ]
                    ) {
                        clearTimeout(
                            codeSaveTimers[
                                roomId
                            ]
                        );

                        delete codeSaveTimers[
                            roomId
                        ];
                    }
                }

                // --------------------------------------------------
                // Record leave in MongoDB
                // --------------------------------------------------
await recordUserLeft(
    roomId,
    username,
    socket.id
);

// --------------------------------------------------
// Get updated room information
// --------------------------------------------------

const updatedRoom = await Room.findOne({
    roomId,
});

// --------------------------------------------------
// Send updated activity to everyone
// --------------------------------------------------

socket
    .in(roomId)
    .emit(
        ACTIONS.DISCONNECTED,
        {
            socketId:
                socket.id,

            username,

            createdBy:
                updatedRoom?.createdBy || '',

            participants:
                updatedRoom?.participants || [],
        }
    );
            }

            delete userSocketMap[
                socket.id
            ];
        }
    );
});

// ==========================================================
// AI CHAT USING GEMINI
// ==========================================================



// ==========================================================
// AI CHAT USING GEMINI
// ==========================================================



app.post('/ai/chat', async (req, res) => {
    try {
        const { message, code, language } = req.body;

        if (!message || !message.trim()) {
            return res.status(400).json({
                error: 'Message is required'
            });
        }

        const prompt = `You are an expert coding assistant.

Programming language: ${language || 'Not specified'}

Current code:
${(code || 'No code provided').slice(0, 3000)}

User question: ${message}

Instructions:
- Answer the complete question.
- Explain code step by step when requested.
- Do not stop halfway through an explanation.
- Use clear headings and code blocks where useful.
- Keep the answer easy for a student to understand.
- Include complete corrected code when asked.`;

        const models = [
            'gemini-3.8-flash',
            'gemini-3.5-flash-lite'
        ];

        let stream = null;
        let lastError = null;

        for (const model of models) {
            try {
                console.log(`Starting Gemini streaming: ${model}`);

                stream = await ai.models.generateContentStream({
                    model,
                    contents: prompt,
                    config: {
                        maxOutputTokens: 1000,
                        temperature: 0.2
                    }
                });

                break;

            } catch (error) {
                lastError = error;
                console.error(`${model} failed:`, error.message);
            }
        }

        if (!stream) {
            throw lastError || new Error('Gemini unavailable');
        }

        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('X-Accel-Buffering', 'no');

        for await (const chunk of stream) {
            if (chunk.text) {
                res.write(chunk.text);
            }
        }

        res.end();

    } catch (error) {
        console.error('Gemini streaming error:', error);

        if (!res.headersSent) {
            return res.status(503).json({
                error: 'AI service is temporarily busy. Please try again.'
            });
        }

        res.end();
    }
});


// ==========================================================
// AI INLINE CODE COMPLETION USING GEMINI
// ==========================================================

app.post(
    '/ai/complete',
    async (req, res) => {
        try {
            const {
                code,
                language =
                    'javascript',
            } = req.body;

            if (
                !code ||
                !code.trim()
            ) {
                return res.json({
                    completion: '',
                });
            }

            const prompt = `
You are an inline code completion engine inside a collaborative code editor.

Programming language: ${language}

Current code:
${code}

Complete the code from where the cursor is currently located.

Rules:
- Return ONLY the code that should be inserted.
- Do not return explanations.
- Do not use markdown code fences.
- Do not repeat the existing code.
- Keep the completion short and useful.
- Prefer completing the current statement, expression, function, loop, or block.
`;

            let response;

            for (
    let attempt = 1;
    attempt <= 2;
    attempt++
) {
                try {
                    response =
                        await ai.models.generateContent(
                            {
                                model:
                                    'gemini-3.8-flash',
                                contents:
                                    prompt,
                            }
                        );

                    break;
                } catch (error) {
                    if (
                        error.status ===
                            503 &&
                        attempt < 3
                    ) {
                        console.log(
                            `Gemini completion busy. Retrying (${attempt}/3)...`
                        );

                        await new Promise(
                            (resolve) =>
                                setTimeout(
                                    resolve,
                                    500
                                )
                        );
                    } else {
                        throw error;
                    }
                }
            }

            const completion =
                response?.text?.trim() ||
                '';

            console.log(
                'AI completion generated:',
                completion
            );

            return res.json({
                completion,
            });
        } catch (error) {
            console.error(
                'Gemini completion error:',
                error
            );

            return res.status(500).json({
                error:
                    'Unable to generate code completion',
            });
        }
    }
);

// ==========================================================
// RUN CODE USING JUDGE0
// ==========================================================


app.post('/run', async (req, res) => {
    try {
        const {
            code,
            input = '',
            language = 'cpp',
        } = req.body;

        if (!code || !code.trim()) {
            return res.status(400).json({
                error: 'Code is required',
            });
        }

        const compilerIds = {
            javascript: 'nodejs-24',
            python: 'python-3.14',
            cpp: 'g++-15',
            java: 'openjdk-25',
        };

        const selectedLanguage =
            String(language).toLowerCase();

        const compiler = compilerIds[selectedLanguage];

        if (!compiler) {
            return res.status(400).json({
                error: `Unsupported language: ${language}`,
            });
        }

        const apiKey = process.env.ONLINECOMPILER_API_KEY;

        if (!apiKey) {
            return res.status(500).json({
                error: 'OnlineCompiler API key is missing.',
            });
        }

        console.log(
            `Running ${selectedLanguage} using ${compiler}`
        );

        const response = await axios.post(
            'https://api.onlinecompiler.io/api/run-code-sync/',
            {
                compiler,
                code,
                input,
                time_limit: 15,
            },
            {
                headers: {
                    Authorization: apiKey,
                    'Content-Type': 'application/json',
                },
                timeout: 60000,
            }
        );

        const data = response.data;

        console.log('OnlineCompiler result:', data);

        return res.json({
            stdout: data.output || '',
            stderr: data.error || '',
            compile_output: '',
            status: data.status || 'Finished',
        });

    } catch (error) {
        console.error('RUN CODE ERROR:', {
            status: error.response?.status,
            data: error.response?.data || error.message,
        });

        return res.status(
            error.response?.status || 500
        ).json({
            error:
                error.response?.data?.error ||
                error.response?.data?.detail ||
                error.message ||
                'Code execution failed.',
        });
    }
});


// ==========================================================
// HOME
// ==========================================================

app.get('/', (req, res) => {
    const htmlContent =
        '<h1>Welcome to the code editor server</h1>';

    res.setHeader(
        'Content-Type',
        'text/html'
    );

    res.send(htmlContent);
});

// ==========================================================
// START SERVER
// ==========================================================

const PORT =
    process.env.PORT ||
    process.env.SERVER_PORT ||
    2000;
const startServer = async () => {
    try {
        await connectDB();

        server.listen(PORT, () => {
            console.log(`Listening on port ${PORT}`);
        });
    } catch (error) {
        console.error('Server startup failed:', error.message);
        process.exit(1);
    }
};

startServer();
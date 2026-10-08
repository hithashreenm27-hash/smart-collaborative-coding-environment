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

app.post('/ai/chat', async (req, res) => {
    try {
        const {
            message,
            code,
            language,
        } = req.body;

        if (
            !message ||
            !message.trim()
        ) {
            return res.status(400).json({
                error: 'Message is required',
            });
        }

        const prompt = `
You are an AI coding assistant inside a collaborative code editor.

Programming language: ${
            language || 'Not specified'
        }

Current editor code:
${
            code ||
            'No code has been written yet.'
        }

User request:
${message}

Please answer the user's request based on the current editor code.
`;

        let response;

        for (
            let attempt = 1;
            attempt <= 3;
            attempt++
        ) {
            try {
                response =
                    await ai.models.generateContent(
                        {
                            model:
                                'gemini-3.5-flash',
                            contents:
                                prompt,
                        }
                    );

                break;
            } catch (error) {
                if (
                    error.status === 503 &&
                    attempt < 3
                ) {
                    console.log(
                        `Gemini busy. Retrying (${attempt}/3)...`
                    );

                    await new Promise(
                        (resolve) =>
                            setTimeout(
                                resolve,
                                2000
                            )
                    );
                } else {
                    throw error;
                }
            }
        }

        res.json({
            reply: response.text,
        });
    } catch (error) {
        console.error(
            'Gemini AI error:',
            error
        );

        res.status(500).json({
            error:
                'Unable to get AI response',
        });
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
                attempt <= 3;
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
                                    2000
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

        if (
            !code ||
            !code.trim()
        ) {
            return res.status(400).json({
                error: 'Code is required',
            });
        }

        const languageIds = {
            javascript: 63,
            python: 71,
            cpp: 54,
            java: 62,
        };

        const selectedLanguage =
            String(language).toLowerCase();

        const languageId =
            languageIds[
                selectedLanguage
            ];

        if (!languageId) {
            return res.status(400).json({
                error: `Unsupported language: ${language}`,
            });
        }

        console.log(
            `Running ${selectedLanguage} with Judge0 language ID ${languageId}`
        );

        // --------------------------------------------------
        // Encode source code and input
        // --------------------------------------------------

        const encodedCode =
            Buffer.from(
                code,
                'utf8'
            ).toString('base64');

        const encodedInput =
            Buffer.from(
                input || '',
                'utf8'
            ).toString('base64');

        // --------------------------------------------------
        // Submit code
        // --------------------------------------------------

        const submissionResponse =
            await axios.post(
                'https://ce.judge0.com/submissions?base64_encoded=true&wait=false',
                {
                    source_code:
                        encodedCode,
                    language_id:
                        languageId,
                    stdin:
                        encodedInput,
                    cpu_time_limit: 2,
                    wall_time_limit: 5,
                },
                {
                    headers: {
                        'Content-Type':
                            'application/json',
                    },
                    timeout: 15000,
                }
            );

        const token =
            submissionResponse
                .data?.token;

        if (!token) {
            console.error(
                'Judge0 submission response:',
                submissionResponse.data
            );

            return res.status(500).json({
                error:
                    'Judge0 did not return a submission token.',
            });
        }

        console.log(
            'Judge0 token:',
            token
        );

        // --------------------------------------------------
        // Wait for execution
        // --------------------------------------------------

        let result = null;

        for (
            let attempt = 0;
            attempt < 30;
            attempt++
        ) {
            await new Promise(
                (resolve) =>
                    setTimeout(
                        resolve,
                        500
                    )
            );

            const resultResponse =
                await axios.get(
                    `https://ce.judge0.com/submissions/${token}?base64_encoded=true`,
                    {
                        timeout: 15000,
                    }
                );

            result =
                resultResponse.data;

            const statusId =
                result?.status?.id;

            console.log(
                `Judge0 attempt ${
                    attempt + 1
                }:`,
                result?.status
                    ?.description
            );

            // 1 = In Queue
            // 2 = Processing
            if (
                statusId !== 1 &&
                statusId !== 2
            ) {
                break;
            }
        }

        if (!result) {
            return res.status(500).json({
                error:
                    'No execution result received.',
            });
        }

        if (
            result.status?.id === 1 ||
            result.status?.id === 2
        ) {
            return res.status(504).json({
                error:
                    'Code execution timed out.',
            });
        }

        // --------------------------------------------------
        // Decode Judge0 response
        // --------------------------------------------------

        const decodeBase64 = (
            value
        ) => {
            if (!value) {
                return '';
            }

            try {
                return Buffer.from(
                    value,
                    'base64'
                ).toString('utf8');
            } catch (error) {
                return value;
            }
        };

        const stdout =
            decodeBase64(
                result.stdout
            );

        const stderr =
            decodeBase64(
                result.stderr
            );

        const compileOutput =
            decodeBase64(
                result.compile_output
            );

        console.log(
            'Program stdout:',
            stdout
        );

        console.log(
            'Program stderr:',
            stderr
        );

        console.log(
            'Compilation output:',
            compileOutput
        );

        console.log(
            'Judge0 status:',
            result.status
        );

        // --------------------------------------------------
        // Return result to frontend
        // --------------------------------------------------

        return res.json({
            stdout,
            stderr,
            compile_output:
                compileOutput,
            status:
                result.status
                    ?.description ||
                'Finished',
        });
    } catch (error) {
        console.error(
            'RUN CODE ERROR:',
            error.response?.data ||
                error.message ||
                error
        );

        return res.status(500).json({
            error:
                error.response?.data
                    ?.error ||
                error.response?.data
                    ?.message ||
                error.message ||
                'Unable to run code.',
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
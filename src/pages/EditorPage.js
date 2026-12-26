import { useState, useRef, useEffect } from 'react';
import axios from 'axios';
import toast from 'react-hot-toast';

import Client from '../components/Client';
import Editor from '../components/Editor';
import AIChat from '../components/AIChat';
import RecommendationPanel from '../components/RecommendationPanel';

import { language, cmtheme } from '../../src/atoms';
import { useRecoilState } from 'recoil';

import ACTIONS from '../actions/Actions';
import { initSocket } from '../socket';

import {
    useLocation,
    useNavigate,
    useParams,
} from 'react-router-dom';

const EditorPage = () => {
    // ==================================================
    // STATE
    // ==================================================

    const [lang, setLang] = useRecoilState(language);
    const [them, setThem] = useRecoilState(cmtheme);

const [clients, setClients] = useState([]);
const [editorCode, setEditorCode] = useState('');
const [socketReady, setSocketReady] = useState(false);

// Room information
const [roomCreator, setRoomCreator] = useState('');
const [participants, setParticipants] = useState([]);

    // Program execution output
    const [programOutput, setProgramOutput] = useState('');

    // ==================================================
    // REFS
    // ==================================================

    const socketRef = useRef(null);
    const codeRef = useRef('');

    // ==================================================
    // ROUTER
    // ==================================================

    const location = useLocation();
    const { roomId } = useParams();
    const reactNavigator = useNavigate();

    const username = location.state?.username || '';

    // ==================================================
    // REDIRECT IF USERNAME IS MISSING
    // ==================================================

    useEffect(() => {
        if (!username) {
            reactNavigator('/', {
                replace: true,
            });
        }
    }, [username, reactNavigator]);

    // ==================================================
    // SOCKET INITIALIZATION
    // ==================================================

    useEffect(() => {
        let mounted = true;

        const initializeSocket = async () => {
            try {
                const socket = await initSocket();

                if (!socket) {
                    throw new Error(
                        'Socket initialization failed'
                    );
                }

                if (!mounted) {
                    socket.disconnect();
                    return;
                }

                socketRef.current = socket;

                socket.on(
                    'connect_error',
                    handleErrors
                );

                socket.on(
                    'connect_failed',
                    handleErrors
                );

                setSocketReady(true);
            } catch (error) {
                console.log(
                    'Socket initialization error:',
                    error
                );

                toast.error(
                    'Socket connection failed, try again later.'
                );

                reactNavigator('/');
            }
        };

        function handleErrors(error) {
            console.log('Socket error:', error);

            toast.error(
                'Socket connection failed, try again later.'
            );

            reactNavigator('/');
        }

        initializeSocket();

        return () => {
            mounted = false;

            if (socketRef.current) {
                socketRef.current.off(
                    'connect_error',
                    handleErrors
                );

                socketRef.current.off(
                    'connect_failed',
                    handleErrors
                );

                socketRef.current.disconnect();

                socketRef.current = null;
            }
        };
    }, [reactNavigator]);

    // ==================================================
    // JOIN ROOM
    // ==================================================

    useEffect(() => {
        if (
            !socketReady ||
            !socketRef.current ||
            !username ||
            !roomId
        ) {
            return;
        }

        const socket = socketRef.current;

        const handleJoined = ({
    clients: joinedClients,
    username: joinedUsername,
    socketId,
    createdBy,
    participants: roomParticipants,
}) => { setRoomCreator(createdBy || '');
setParticipants(roomParticipants || []);
            if (joinedUsername !== username) {
                toast.success(
                    `${joinedUsername} joined the room.`
                );

                console.log(
                    `${joinedUsername} joined`
                );
            }

            setClients((previousClients) => {
                const serverClientIds = new Set(
                    (joinedClients || []).map(
                        (client) => client.socketId
                    )
                );

                const offlineClients =
                    previousClients.filter(
                        (client) =>
                            !serverClientIds.has(
                                client.socketId
                            )
                    );

                const onlineClients =
                    (joinedClients || []).map(
                        (client) => ({
                            ...client,
                            online: true,
                        })
                    );

                return [
                    ...onlineClients,
                    ...offlineClients,
                ];
            });

            if (socket.id !== socketId) {
                socket.emit(ACTIONS.SYNC_CODE, {
                    code: codeRef.current || '',
                    socketId,
                });
            }
        };
const handleDisconnected = ({
    socketId,
    username: disconnectedUsername,
    createdBy,
    participants: roomParticipants,
}) => {
    setRoomCreator(createdBy || '');
    setParticipants(roomParticipants || []);

    toast.success(
        `${disconnectedUsername || 'User'} left the room.`
    );

    setClients((previousClients) =>
        previousClients.map((client) =>
            client.socketId === socketId
                ? {
                    ...client,
                    online: false,
                }
                : client
        )
    );
};

        socket.on(
            ACTIONS.JOINED,
            handleJoined
        );

        socket.on(
            ACTIONS.DISCONNECTED,
            handleDisconnected
        );

        socket.emit(ACTIONS.JOIN, {
            roomId,
            username,
        });

        return () => {
            socket.off(
                ACTIONS.JOINED,
                handleJoined
            );

            socket.off(
                ACTIONS.DISCONNECTED,
                handleDisconnected
            );
        };
    }, [
        socketReady,
        roomId,
        username,
    ]);

    // ==================================================
    // COPY ROOM ID
    // ==================================================

    async function copyRoomId() {
        try {
            await navigator.clipboard.writeText(
                roomId
            );

            toast.success(
                'Room ID copied!'
            );
        } catch (error) {
            console.log(
                'Copy error:',
                error
            );

            toast.error(
                'Unable to copy Room ID.'
            );
        }
    }

    // ==================================================
    // LEAVE ROOM
    // ==================================================

    function leaveRoom() {
        if (socketRef.current) {
            socketRef.current.emit(
                ACTIONS.LEAVE,
                {
                    roomId,
                    username,
                }
            );

            socketRef.current.disconnect();
            socketRef.current = null;
        }

        reactNavigator('/');
    }

    // ==================================================
    // RUN CODE
    // ==================================================

    async function runCode() {
        try {
            console.log('RUN BUTTON CLICKED');
            console.log('Code:', editorCode);
            console.log('Language:', lang);

            if (!editorCode.trim()) {
                toast.error(
                    'Write some code first.'
                );
                return;
            }

            setProgramOutput('Running...');

            toast.loading(
                'Running code...',
                {
                    id: 'run-code',
                }
            );

            const BACKEND_URL =
    process.env.REACT_APP_BACKEND_URL_NEW  ||
    "http://localhost:2000";

const response = await axios.post(
    `${BACKEND_URL}/run`,
                {
                    code: editorCode,
                    language: lang,
                    input: '',
                },
                {
                    timeout: 30000,
                }
            );

            console.log(
                'RUN RESPONSE:',
                response.data
            );

            toast.dismiss('run-code');

            const result = response.data;

            // Compilation error
            if (result.compile_output) {
                setProgramOutput(
                    `Compilation Error:\n${result.compile_output}`
                );

                toast.error(
                    'Compilation failed.'
                );

                return;
            }

            // Runtime error
            if (result.stderr) {
                setProgramOutput(
                    `Runtime Error:\n${result.stderr}`
                );

                toast.error(
                    'Runtime error.'
                );

                return;
            }

            // Successful output
            setProgramOutput(
                result.stdout ||
                    '(Program produced no output)'
            );

            console.log(
                'PROGRAM OUTPUT:',
                result.stdout
            );

            toast.success(
                'Code executed successfully!'
            );
        } catch (error) {
            toast.dismiss('run-code');

            console.error(
                'FRONTEND RUN ERROR:',
                error
            );

            console.error(
                'Response:',
                error.response?.data
            );

            const message =
                error.response?.data?.error ||
                error.message ||
                'Unable to run code.';

            setProgramOutput(
                `Error:\n${message}`
            );

            toast.error(message);
        }
    }

    // ==================================================
    // ONLINE USERS
    // ==================================================

    const onlineCount = clients.filter(
        (client) =>
            client.online !== false
    ).length;

    // ==================================================
    // UI
    // ==================================================

    return (
        <div className="mainWrap">

            {/* ==================================================
                LEFT SIDEBAR
            ================================================== */}

            <div className="aside">
                <div className="asideInner">

                    <div className="connectedHeader">
                        <h3>Connected</h3>

                        <span>
                            {onlineCount} online
                        </span>
                    </div>

                    <div className="clientsList">
                        {clients.map(
                            (client) => (
                                <div
                                    key={
                                        client.socketId
                                    }
                                    className={`clientStatus ${
                                        client.online ===
                                        false
                                            ? 'offline'
                                            : 'online'
                                    }`}
                                >
                                    <Client
                                        username={
                                            client.username
                                        }
                                    />

                                    <span className="onlineIndicator">
                                        {client.online ===
                                        false
                                            ? '● Offline'
                                            : '● Online'}
                                    </span>
                                </div>
                            )
                        )}
                    </div>
                    {/* Room Creator */}

<div
    style={{
        marginTop: '20px',
        paddingTop: '15px',
        borderTop: '1px solid #333',
    }}
>
    <div
        style={{
            color: '#aaa',
            fontSize: '13px',
            fontWeight: '600',
            marginBottom: '8px',
        }}
    >
        ROOM CREATOR
    </div>

    <div
        style={{
            color: '#fff',
            fontSize: '14px',
        }}
    >
        {roomCreator || 'Unknown'}
    </div>
</div>
{/* Room Activity */}

<div
    style={{
        marginTop: '20px',
        paddingTop: '15px',
        borderTop: '1px solid #333',
    }}
>
    <div
        style={{
            color: '#aaa',
            fontSize: '13px',
            fontWeight: '600',
            marginBottom: '8px',
        }}
    >
        ROOM ACTIVITY
    </div>

    <div
        style={{
            maxHeight: '180px',
            overflowY: 'auto',
        }}
    >
        {participants.length === 0 ? (
            <div
                style={{
                    color: '#777',
                    fontSize: '13px',
                }}
            >
                No activity yet.
            </div>
        ) : (
            [...participants]
                .reverse()
                .map((participant, index) => {
                    const hasLeft = participant.leftAt;

                    return (
                        <div
                            key={`${participant.username}-${participant.joinedAt}-${index}`}
                            style={{
                                marginBottom: '8px',
                                fontSize: '13px',
                                color: hasLeft
                                    ? '#aaa'
                                    : '#fff',
                            }}
                        >
                            <span>
                                {hasLeft ? '🔴' : '🟢'}
                            </span>{' '}
                            <strong>
                                {participant.username}
                            </strong>{' '}
                            {hasLeft
                                ? 'left'
                                : 'joined'}
                        </div>
                    );
                })
        )}
    </div>
</div>

                    {/* Language */}

                    <div className="languageSelect">
                        <label>
                            Language
                        </label>

                        <select
                            value={lang}
                            onChange={(e) => {
    const selectedLanguage = e.target.value;

    setLang(selectedLanguage);

    socketRef.current?.emit('LANGUAGE_CHANGE', {
        roomId,
        language: selectedLanguage,
    });
}}
                        >
                            <option value="javascript">
                                JavaScript
                            </option>

                            <option value="python">
                                Python
                            </option>

                            <option value="cpp">
                                C++
                            </option>

                            <option value="java">
                                Java
                            </option>
                        </select>
                    </div>

                    {/* Theme */}

                    <div className="themeSelect">
                        <label>
                            Theme
                        </label>

                        <select
                            value={them}
                            onChange={(e) =>
                                setThem(
                                    e.target.value
                                )
                            }
                        >
                            <option value="dracula">
                                Dracula
                            </option>

                            <option value="default">
                                Default
                            </option>

                            <option value="monokai">
                                Monokai
                            </option>
                        </select>
                    </div>
                </div>

                {/* Sidebar buttons */}

                <div className="asideBottom">

                    <button
                        className="copyBtn"
                        onClick={
                            copyRoomId
                        }
                    >
                        Copy ROOM ID
                    </button>

                    <button
                        className="runBtn"
                        onClick={
                            runCode
                        }
                    >
                        ▶ Run Code
                    </button>

                    <button
                        className="leaveBtn"
                        onClick={
                            leaveRoom
                        }
                    >
                        Leave
                    </button>

                </div>
            </div>

            {/* ==================================================
                MAIN EDITOR AREA
            ================================================== */}

            <div className="editorWrap">

                {/* Editor + AI */}

                <div className="editorTop">

                    <div
                        className="editorMain"
                        style={{
                            width: '65%',
                            height: '100%',
                        }}
                    >
                        {socketReady &&
                        username ? (
                            <Editor
                                socketRef={
                                    socketRef
                                }
                                roomId={
                                    roomId
                                }
                                language={
                                    lang
                                }
                                onCodeChange={(
                                    code
                                ) => {
                                    codeRef.current =
                                        code;

                                    setEditorCode(
                                        code
                                    );
                                }}
                            />
                        ) : (
                            <div
                                style={{
                                    height: '100%',
                                    display:
                                        'flex',
                                    alignItems:
                                        'center',
                                    justifyContent:
                                        'center',
                                    color: '#888',
                                }}
                            >
                                Connecting...
                            </div>
                        )}
                    </div>

                    <div className="aiSidebar">
                        <AIChat
                            code={
                                editorCode
                            }
                            language={
                                lang
                            }
                        />
                    </div>
                    

                </div>

                {/* ==================================================
                    PROGRAM OUTPUT
                ================================================== */}

                <div
                    className="programOutputArea"
                    style={{
                        background:
                            '#111',
                        borderTop:
                            '1px solid #333',
                        padding:
                            '12px 16px',
                        minHeight:
                            '120px',
                        maxHeight:
                            '220px',
                        overflow:
                            'auto',
                        color: '#fff',
                        fontFamily:
                            'monospace',
                    }}
                >
                    <div
                        style={{
                            color: '#aaa',
                            fontSize:
                                '13px',
                            marginBottom:
                                '8px',
                            fontWeight:
                                '600',
                        }}
                    >
                        PROGRAM OUTPUT
                    </div>

                    <pre
                        style={{
                            margin: 0,
                            whiteSpace:
                                'pre-wrap',
                            wordBreak:
                                'break-word',
                            color:
                                '#e5e5e5',
                        }}
                    >
                        {programOutput ||
                            'Click "Run Code" to see the output here.'}
                    </pre>
                </div>

                {/* ==================================================
                    RECOMMENDATIONS
                ================================================== */}

                <div className="recommendationArea">
                    <RecommendationPanel
                        code={
                            editorCode
                        }
                        language={
                            lang
                        }
                    />
                </div>

            </div>
        </div>
    );
};

export default EditorPage;
import {io} from 'socket.io-client';

export const initSocket = async () => {
    const options = {
        'force new connection': true,
        reconnectionAttempt: 'Infinity',
        timeout: 10000,
        transports: ['websocket'],
    };
    const BACKEND_URL =
    process.env.REACT_APP_BACKEND_URL_NEW ||
    "http://localhost:2000";

return io(BACKEND_URL, options);
   // return io(process.env.REACT_APP_BACKEND_URL_NEW, options); if using env

};
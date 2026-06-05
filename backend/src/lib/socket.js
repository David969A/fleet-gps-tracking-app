let ioServer;

export function setIo(io) {
  ioServer = io;
}

export function emitToOrganization(organizationId, event, payload) {
  ioServer?.to(`organization:${organizationId}`).emit(event, payload);
}


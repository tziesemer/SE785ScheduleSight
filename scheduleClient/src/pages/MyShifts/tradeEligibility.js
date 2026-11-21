// Rules for which of a coworker's shifts a worker is allowed to take in a trade

// True if two shifts overlap in time at all
export function shiftsOverlap(a, b) {
    const aStart = new Date(a.startsAt);
    const aEnd = new Date(a.endsAt);
    const bStart = new Date(b.startsAt);
    const bEnd = new Date(b.endsAt);

    return bStart < aEnd && aStart < bEnd;
}

export function getTradableShifts(peerAssignments, myAssignments, givingUp) {
    const myRemainingShifts = myAssignments.filter(
        (mine) => mine.assignmentId !== givingUp.assignmentId,
    );

    return peerAssignments.filter((theirs) => {
        if (theirs.shiftStatus !== "published") return false;
        
        const conflicts = myRemainingShifts.some((mine) => shiftsOverlap(mine, theirs));
        if (conflicts) return false;

        const sameShift = String(theirs.shiftId) === String(givingUp.shiftId);
        const sameWorkstation = String(theirs.workstationId) === String(givingUp.workstationId);
        if (sameShift && sameWorkstation) return false;
        
        return true;
    });
}
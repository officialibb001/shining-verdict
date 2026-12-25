// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {GoodPoll} from "./goodbuild/GoodPoll.sol";

contract CampusBallot is GoodPoll {
    constructor(address publisher) GoodPoll(false, publisher) {}
}

contract ShiningVerdict32ed {
    CampusBallot public immutable ballot;

    constructor() {
        // The factory owns the child and exposes no way to open a second ballot.
        CampusBallot child = new CampusBallot(address(this));
        child.createPoll(unicode"Where should we hold Saturday’s group read?", 3, uint64(block.timestamp + 7 days));
        ballot = child;
    }
}

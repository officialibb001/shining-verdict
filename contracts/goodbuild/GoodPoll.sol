// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// GoodBuild template: polls where each wallet votes once. A poll has a question, 2 to 10 choices and an end time; votes are public and final. Creating polls is open to anyone, or to the owner only.
/// Built from audited OpenZeppelin parts and tested by GoodBuild. Inherit it; don't copy or edit it.

import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {Ownable2Step} from "@openzeppelin/contracts/access/Ownable2Step.sol";

abstract contract GoodPoll is Ownable2Step {
    struct Poll {
        address creator;
        uint64 endsAt;
        uint8 choices;
        string question;
    }

    uint256 public constant MAX_CHOICES = 10;
    uint256 public constant MAX_QUESTION = 280;

    /// When false, only the owner creates polls.
    bool public immutable anyoneCanCreate;
    uint256 public pollCount;
    mapping(uint256 => Poll) private polls;
    mapping(uint256 => mapping(uint256 => uint256)) public votesFor;
    mapping(uint256 => mapping(address => uint256)) private choicePlusOne;

    error BadChoices();
    error QuestionTooLong();
    error EndInPast();
    error NoSuchPoll();
    error PollClosed();
    error AlreadyVoted();
    error NotAllowed();

    event PollCreated(uint256 indexed id, address indexed creator, string question, uint8 choices, uint64 endsAt);
    event Voted(uint256 indexed id, address indexed voter, uint8 choice);

    constructor(bool anyoneCanCreate_, address owner_) Ownable(owner_) {
        anyoneCanCreate = anyoneCanCreate_;
    }

    function createPoll(string calldata question, uint8 choices, uint64 endsAt) external returns (uint256 id) {
        if (!anyoneCanCreate && msg.sender != owner()) revert NotAllowed();
        if (choices < 2 || choices > MAX_CHOICES) revert BadChoices();
        if (bytes(question).length == 0 || bytes(question).length > MAX_QUESTION) revert QuestionTooLong();
        if (endsAt <= block.timestamp) revert EndInPast();
        id = ++pollCount;
        polls[id] = Poll(msg.sender, endsAt, choices, question);
        emit PollCreated(id, msg.sender, question, choices, endsAt);
    }

    /// choice is 0-based.
    function vote(uint256 id, uint8 choice) external {
        Poll storage p = polls[id];
        if (p.choices == 0) revert NoSuchPoll();
        if (block.timestamp >= p.endsAt) revert PollClosed();
        if (choice >= p.choices) revert BadChoices();
        if (choicePlusOne[id][msg.sender] != 0) revert AlreadyVoted();
        choicePlusOne[id][msg.sender] = uint256(choice) + 1;
        votesFor[id][choice] += 1;
        emit Voted(id, msg.sender, choice);
    }

    function getPoll(uint256 id) external view returns (Poll memory) {
        return polls[id];
    }

    /// Every choice's count, in order.
    function results(uint256 id) external view returns (uint256[] memory counts) {
        uint8 n = polls[id].choices;
        counts = new uint256[](n);
        for (uint256 i = 0; i < n; i++) counts[i] = votesFor[id][i];
    }

    function hasVoted(uint256 id, address voter) external view returns (bool) {
        return choicePlusOne[id][voter] != 0;
    }

    /// The voter's choice, or -1 if they haven't voted.
    function choiceOf(uint256 id, address voter) external view returns (int256) {
        return int256(choicePlusOne[id][voter]) - 1;
    }
}

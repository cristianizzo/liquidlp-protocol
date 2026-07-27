import {BigDecimal} from "@graphprotocol/graph-ts";
import {Borrowed, Repaid} from "../generated/LendingEngine/LendingEngine";
import {BorrowEvent, RepayEvent, Position, Market} from "../generated/schema";
import {getOrCreateProtocolStats, toDecimal} from "./helpers/common";

// Borrow amounts are denominated in the position's market borrow asset — resolve its decimals.
function borrowDecimals(positionId: string): i32 {
    let p = Position.load(positionId);
    if (p == null) return 6;
    let m = Market.load(p.market);
    return m == null ? 6 : m.decimals;
}

export function handleBorrowed(event: Borrowed): void {
    let id = event.params.positionId.toString();
    let dec = borrowDecimals(id);
    let amount = toDecimal(event.params.amount, dec);
    let totalDebt = toDecimal(event.params.totalDebt, dec);

    let be = new BorrowEvent(event.transaction.hash.toHex() + "-" + event.logIndex.toString());
    be.position = id;
    be.borrower = event.params.borrower;
    be.amount = amount;
    be.totalDebt = totalDebt;
    be.timestamp = event.block.timestamp;
    be.txHash = event.transaction.hash;
    be.save();

    let position = Position.load(id);
    if (position != null) {
        position.currentDebt = totalDebt;
        position.status = "borrowed";
        position.updatedAt = event.block.timestamp;
        position.save();
    }

    let stats = getOrCreateProtocolStats();
    stats.totalBorrowed = stats.totalBorrowed.plus(amount);
    stats.save();
}

export function handleRepaid(event: Repaid): void {
    let id = event.params.positionId.toString();
    let dec = borrowDecimals(id);
    let amount = toDecimal(event.params.amount, dec);
    let remainingDebt = toDecimal(event.params.remainingDebt, dec);

    let re = new RepayEvent(event.transaction.hash.toHex() + "-" + event.logIndex.toString());
    re.position = id;
    re.repayer = event.params.repayer;
    re.amount = amount;
    re.remainingDebt = remainingDebt;
    re.timestamp = event.block.timestamp;
    re.txHash = event.transaction.hash;
    re.save();

    let position = Position.load(id);
    if (position != null) {
        position.currentDebt = remainingDebt;
        if (event.params.remainingDebt.isZero()) {
            position.status = "active";
        }
        position.updatedAt = event.block.timestamp;
        position.save();
    }

    let stats = getOrCreateProtocolStats();
    stats.totalBorrowed = stats.totalBorrowed.minus(amount);
    if (stats.totalBorrowed.lt(BigDecimal.zero())) {
        stats.totalBorrowed = BigDecimal.zero();
    }
    stats.save();
}

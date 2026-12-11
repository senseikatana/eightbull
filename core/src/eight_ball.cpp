#include "eightbull/eight_ball.hpp"

#include <algorithm>

namespace eightbull::eight_ball {
namespace {

constexpr int group_index(Group group) noexcept {
    return group == Group::stripes ? 1 : 0;
}

constexpr Group other_group(Group group) noexcept {
    return group == Group::solids ? Group::stripes : Group::solids;
}

int remaining_for(const TableState& state, Group group) noexcept {
    if (group == Group::open) {
        return state.remaining_by_group[0] + state.remaining_by_group[1];
    }
    return state.remaining_by_group[group_index(group)];
}

} // namespace

ShotOutcome apply_shot(TableState& state, const Shot& shot) noexcept {
    ShotOutcome outcome;

    if (shot.potted_solids < 0 || shot.potted_stripes < 0) {
        outcome.result = ShotResult::foul;
        outcome.foul = true;
        state.current_player = 1 - state.current_player;
        return outcome;
    }

    const int player = state.current_player == 1 ? 1 : 0;
    state.current_player = player;
    const Group group_before = state.groups[player];
    const int remaining_before = remaining_for(state, group_before);

    bool wrong_first_contact = false;
    if (shot.first_contact) {
        if (group_before == Group::open) {
            wrong_first_contact = shot.first_contact_eight_ball;
        } else if (remaining_before == 0) {
            wrong_first_contact = !shot.first_contact_eight_ball;
        } else {
            wrong_first_contact =
                shot.first_contact_eight_ball ||
                (shot.first_contact_group != Group::open &&
                 shot.first_contact_group != group_before);
        }
    }

    const bool any_ball_potted = shot.potted_solids > 0 || shot.potted_stripes > 0 ||
                                 shot.potted_eight_ball;
    const bool foul = !shot.first_contact || shot.cue_ball_potted || wrong_first_contact ||
                      (!shot.rail_after_contact && !any_ball_potted);

    outcome.foul = foul;

    // El destino del 8 se decide con el estado anterior al tiro: si el jugador
    // todavía tenía bolas de su grupo, embolsar el 8 es derrota.
    const bool eight_was_legal = group_before != Group::open && remaining_before == 0;
    if (shot.potted_eight_ball) {
        state.eight_ball_on_table = false;
        if (eight_was_legal && !foul) {
            outcome.result = ShotResult::win;
            return outcome;
        }
        outcome.result = ShotResult::loss;
        return outcome;
    }

    // La mesa solo se asigna tras un tiro legal. En falta sigue abierta.
    if (!foul && group_before == Group::open) {
        Group candidate = Group::open;
        if (shot.potted_solids > 0 && shot.potted_stripes == 0) {
            candidate = Group::solids;
        } else if (shot.potted_stripes > 0 && shot.potted_solids == 0) {
            candidate = Group::stripes;
        } else if (shot.potted_solids > 0 && shot.potted_stripes > 0) {
            if (shot.first_contact_group == Group::solids ||
                shot.first_contact_group == Group::stripes) {
                candidate = shot.first_contact_group;
            } else {
                candidate = shot.potted_solids >= shot.potted_stripes ? Group::solids
                                                                     : Group::stripes;
            }
        }

        if (candidate != Group::open) {
            state.groups[player] = candidate;
            state.groups[1 - player] = other_group(candidate);
            outcome.assigned_group = candidate;
        }
    }

    state.remaining_by_group[0] =
        std::max(0, state.remaining_by_group[0] - shot.potted_solids);
    state.remaining_by_group[1] =
        std::max(0, state.remaining_by_group[1] - shot.potted_stripes);

    const Group effective_group = state.groups[player];
    const bool potted_own =
        (effective_group == Group::solids && shot.potted_solids > 0) ||
        (effective_group == Group::stripes && shot.potted_stripes > 0);

    if (foul) {
        outcome.result = ShotResult::foul;
        state.current_player = 1 - player;
        return outcome;
    }

    outcome.result = ShotResult::legal;
    outcome.turn_continues = potted_own;
    if (!potted_own) {
        state.current_player = 1 - player;
    }
    return outcome;
}

std::string_view to_string(Group group) noexcept {
    switch (group) {
    case Group::open:
        return "open";
    case Group::solids:
        return "solids";
    case Group::stripes:
        return "stripes";
    }
    return "unknown";
}

std::string_view to_string(ShotResult result) noexcept {
    switch (result) {
    case ShotResult::legal:
        return "legal";
    case ShotResult::foul:
        return "foul";
    case ShotResult::loss:
        return "loss";
    case ShotResult::win:
        return "win";
    }
    return "unknown";
}

} // namespace eightbull::eight_ball

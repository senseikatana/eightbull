#include "eightbull/darts.hpp"

namespace eightbull::darts {

void end_turn(State& state) noexcept {
    if (state.finished) {
        return;
    }
    state.current_player = state.current_player == 1 ? 0 : 1;
    state.turn_start_remaining = state.remaining[state.current_player];
    state.darts_thrown_in_turn = 0;
}

ThrowResult apply_throw(State& state, int points, bool is_double) noexcept {
    if (state.finished || points < 0 || points > 60) {
        return ThrowResult::invalid;
    }

    const int player = state.current_player == 1 ? 1 : 0;
    state.current_player = player;
    const int next = state.remaining[player] - points;
    const bool checkout = next == 0;
    const bool bust = next < 0 || (state.double_out && next == 1) ||
                      (state.double_out && checkout && !is_double);

    if (bust) {
        state.remaining[player] = state.turn_start_remaining;
        end_turn(state);
        return ThrowResult::bust;
    }

    state.remaining[player] = next;

    if (checkout) {
        state.finished = true;
        state.winner = player;
        return ThrowResult::won;
    }

    ++state.darts_thrown_in_turn;
    if (state.darts_thrown_in_turn >= 3) {
        end_turn(state);
    }
    return ThrowResult::scored;
}

std::string_view to_string(ThrowResult result) noexcept {
    switch (result) {
    case ThrowResult::scored:
        return "scored";
    case ThrowResult::bust:
        return "bust";
    case ThrowResult::won:
        return "won";
    case ThrowResult::invalid:
        return "invalid";
    }
    return "unknown";
}

} // namespace eightbull::darts

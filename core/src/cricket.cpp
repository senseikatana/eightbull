#include "eightbull/cricket.hpp"

#include <algorithm>

namespace eightbull::cricket {
namespace {

int target_index(int target) noexcept {
    for (int i = 0; i < kTargetCount; ++i) {
        if (kTargetValues[static_cast<std::size_t>(i)] == target) {
            return i;
        }
    }
    return -1;
}

bool all_closed(const State& state, int player) noexcept {
    return std::all_of(state.marks[static_cast<std::size_t>(player)].begin(),
                       state.marks[static_cast<std::size_t>(player)].end(),
                       [](int marks) { return marks >= 3; });
}

} // namespace

HitResult apply_hit(State& state, int target, int multiplier) noexcept {
    if (state.finished || multiplier < 1 || multiplier > 3) {
        return HitResult::invalid;
    }

    const int index = target_index(target);
    if (index < 0 || (target == 25 && multiplier == 3)) {
        return HitResult::invalid;
    }

    const int player = state.current_player == 1 ? 1 : 0;
    const int opponent = 1 - player;
    state.current_player = player;

    auto& player_marks = state.marks[static_cast<std::size_t>(player)];
    const auto& opponent_marks = state.marks[static_cast<std::size_t>(opponent)];
    const auto slot = static_cast<std::size_t>(index);

    HitResult result = HitResult::marked;

    if (player_marks[slot] >= 3) {
        if (opponent_marks[slot] >= 3) {
            result = HitResult::closed;
        } else {
            state.score[static_cast<std::size_t>(player)] += target * multiplier;
            result = HitResult::scored;
        }
    } else {
        const int total = player_marks[slot] + multiplier;
        player_marks[slot] = std::min(3, total);
        const int excess = std::max(0, total - 3);
        if (excess > 0 && opponent_marks[slot] < 3) {
            state.score[static_cast<std::size_t>(player)] += target * excess;
            result = HitResult::scored;
        }
    }

    if (all_closed(state, player) &&
        state.score[static_cast<std::size_t>(player)] >=
            state.score[static_cast<std::size_t>(opponent)]) {
        state.finished = true;
        state.winner = player;
        return HitResult::won;
    }

    return result;
}

std::string_view to_string(HitResult result) noexcept {
    switch (result) {
    case HitResult::marked:
        return "marked";
    case HitResult::scored:
        return "scored";
    case HitResult::closed:
        return "closed";
    case HitResult::won:
        return "won";
    case HitResult::invalid:
        return "invalid";
    }
    return "unknown";
}

} // namespace eightbull::cricket

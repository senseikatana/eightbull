#pragma once

#include <array>
#include <string_view>

namespace eightbull::eight_ball {

enum class Group { open, solids, stripes };
enum class ShotResult { legal, foul, loss, win };

// Un frame se modela como estado puro: sin mesa, sin render y sin red.
struct TableState {
    std::array<Group, 2> groups{Group::open, Group::open};
    std::array<int, 2> remaining_by_group{7, 7}; // [solids, stripes]
    bool eight_ball_on_table{true};
    int current_player{0};
};

// Resultado observado de un tiro. El launcher o el cliente lo rellenan; core solo valida.
struct Shot {
    bool first_contact{false};
    bool rail_after_contact{false};
    bool cue_ball_potted{false};
    bool potted_eight_ball{false};
    bool first_contact_eight_ball{false};
    Group first_contact_group{Group::open};
    int potted_solids{0};
    int potted_stripes{0};
};

struct ShotOutcome {
    ShotResult result{ShotResult::legal};
    bool foul{false};
    bool turn_continues{false};
    Group assigned_group{Group::open};
};

[[nodiscard]] ShotOutcome apply_shot(TableState& state, const Shot& shot) noexcept;
[[nodiscard]] std::string_view to_string(Group group) noexcept;
[[nodiscard]] std::string_view to_string(ShotResult result) noexcept;

} // namespace eightbull::eight_ball

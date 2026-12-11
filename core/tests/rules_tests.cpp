#include "eightbull/cricket.hpp"
#include "eightbull/darts.hpp"
#include "eightbull/eight_ball.hpp"
#include "eightbull/version.hpp"

#include <iostream>
#include <string>
#include <string_view>

namespace {

int failures = 0;

void expect(bool condition, std::string_view message) {
    if (!condition) {
        ++failures;
        std::cerr << "FALLO: " << message << '\n';
    }
}

void test_eight_ball() {
    using namespace eightbull::eight_ball;

    {
        TableState state;
        state.groups = {Group::solids, Group::stripes};
        state.remaining_by_group = {3, 7};
        Shot shot;
        shot.first_contact = true;
        shot.first_contact_group = Group::solids;
        shot.rail_after_contact = true;
        shot.potted_eight_ball = true;
        const auto outcome = apply_shot(state, shot);
        expect(outcome.result == ShotResult::loss, "8-ball temprano debe ser derrota");
    }

    {
        TableState state;
        state.groups = {Group::solids, Group::stripes};
        state.remaining_by_group = {0, 7};
        Shot shot;
        shot.first_contact = true;
        shot.first_contact_eight_ball = true;
        shot.rail_after_contact = true;
        shot.potted_eight_ball = true;
        const auto outcome = apply_shot(state, shot);
        expect(outcome.result == ShotResult::win, "8-ball tras limpiar el grupo debe ganar");
        expect(!state.eight_ball_on_table, "el 8 sale de la mesa al ganar");
    }

    {
        TableState state;
        state.groups = {Group::solids, Group::stripes};
        state.remaining_by_group = {3, 7};
        Shot shot;
        shot.first_contact = true;
        shot.first_contact_group = Group::solids;
        shot.rail_after_contact = true;
        shot.cue_ball_potted = true;
        const auto outcome = apply_shot(state, shot);
        expect(outcome.foul, "meter la blanca es falta");
        expect(state.current_player == 1, "la falta cambia el turno");
    }

    {
        TableState state;
        Shot shot;
        shot.first_contact = true;
        shot.first_contact_group = Group::solids;
        shot.rail_after_contact = true;
        shot.potted_solids = 1;
        const auto outcome = apply_shot(state, shot);
        expect(outcome.assigned_group == Group::solids, "el primer tiro legal asigna grupo");
        expect(state.groups[0] == Group::solids && state.groups[1] == Group::stripes,
               "los grupos quedan enfrentados");
        expect(state.remaining_by_group[0] == 6, "se descuenta la bola embolsada");
        expect(outcome.turn_continues, "embolsar bola propia mantiene el turno");
    }

    {
        TableState state;
        state.groups = {Group::solids, Group::stripes};
        state.remaining_by_group = {3, 7};
        Shot shot;
        shot.first_contact = true;
        shot.first_contact_group = Group::stripes;
        shot.rail_after_contact = true;
        shot.potted_solids = 1;
        const auto outcome = apply_shot(state, shot);
        expect(outcome.foul, "tocar primero el grupo equivocado es falta");
        expect(state.current_player == 1, "la falta cambia el turno");
    }

    {
        TableState state;
        state.groups = {Group::solids, Group::stripes};
        state.remaining_by_group = {3, 7};
        Shot shot;
        shot.first_contact = true;
        shot.first_contact_group = Group::solids;
        shot.rail_after_contact = false;
        shot.potted_solids = 1;
        const auto outcome = apply_shot(state, shot);
        expect(!outcome.foul, "una bola embolsada cuenta como rail");
        expect(outcome.turn_continues, "bola propia mantiene turno aunque no toque banda");
    }

    {
        TableState state;
        state.groups = {Group::solids, Group::stripes};
        state.remaining_by_group = {3, 7};
        Shot shot;
        shot.first_contact = true;
        shot.first_contact_group = Group::solids;
        shot.rail_after_contact = false;
        const auto outcome = apply_shot(state, shot);
        expect(outcome.foul, "sin banda y sin bola es falta");
    }
}

void test_darts() {
    using namespace eightbull::darts;

    {
        State state;
        const auto result = apply_throw(state, 60, false);
        expect(result == ThrowResult::scored, "60 debe puntuar");
        expect(state.remaining[0] == 441, "501 - 60 = 441");
        expect(state.darts_thrown_in_turn == 1, "cuenta el dardo");
    }

    {
        State state;
        (void)apply_throw(state, 20, false);
        (void)apply_throw(state, 20, false);
        (void)apply_throw(state, 20, false);
        expect(state.current_player == 1, "tres dardos cambian de jugador");
        expect(state.remaining[0] == 441, "el jugador uno conserva 441");
        expect(state.turn_start_remaining == 501, "el nuevo turno arranca en 501");
    }

    {
        State state;
        state.remaining = {2, 501};
        state.turn_start_remaining = 2;
        const auto result = apply_throw(state, 2, false);
        expect(result == ThrowResult::bust, "dejar 0 sin doble es bust con double-out");
        expect(state.remaining[0] == 2, "el bust restaura el marcador del turno");
        expect(state.current_player == 1, "el bust termina el turno");
    }

    {
        State state;
        state.remaining = {40, 501};
        state.turn_start_remaining = 40;
        const auto result = apply_throw(state, 40, true);
        expect(result == ThrowResult::won, "cerrar con doble gana");
        expect(state.finished && state.winner == 0, "el estado queda terminado");
    }

    {
        State state;
        state.double_out = false;
        state.remaining = {40, 501};
        state.turn_start_remaining = 40;
        const auto result = apply_throw(state, 40, false);
        expect(result == ThrowResult::won, "sin double-out cualquier cierre gana");
    }

    {
        State state;
        const auto result = apply_throw(state, 61, false);
        expect(result == ThrowResult::invalid, "61 no es una tirada válida");
    }

    {
        State state;
        state.remaining = {30, 501};
        state.turn_start_remaining = 30;
        const auto result = apply_throw(state, 60, false);
        expect(result == ThrowResult::bust, "pasarse de 0 es bust");
        expect(state.remaining[0] == 30, "el bust restaura el marcador");
    }
}

void test_cricket() {
    using namespace eightbull::cricket;

    {
        State state;
        const auto first = apply_hit(state, 20, 3);
        expect(first == HitResult::marked, "triple 20 cierra sin anotar de más");
        expect(state.marks[0][0] == 3, "tres marcas");
        const auto second = apply_hit(state, 20, 1);
        expect(second == HitResult::scored, "con el 20 cerrado se anota");
        expect(state.score[0] == 20, "20 puntos");
    }

    {
        State state;
        state.marks[0][0] = 2;
        const auto result = apply_hit(state, 20, 3);
        expect(result == HitResult::scored, "el exceso al cerrar anota");
        expect(state.marks[0][0] == 3, "las marcas se recortan a 3");
        expect(state.score[0] == 40, "dos marcas de exceso valen 40");
    }

    {
        State state;
        state.marks[0][0] = 3;
        state.marks[1][0] = 3;
        const auto result = apply_hit(state, 20, 1);
        expect(result == HitResult::closed, "si ambos cerraron no se anota");
        expect(state.score[0] == 0, "sin puntos");
    }

    {
        State state;
        for (const int target : kTargetValues) {
            if (target == 25) {
                expect(apply_hit(state, 25, 2) == HitResult::marked, "doble bull marca 2");
                const auto result = apply_hit(state, 25, 1);
                expect(result == HitResult::won, "cerrar el bull termina la partida");
            } else {
                (void)apply_hit(state, target, 3);
            }
        }
        expect(state.finished, "con todos los targets cerrados y empate se gana");
        expect(state.winner == 0, "gana el jugador que cierra");
    }

    {
        State state;
        state.marks[0] = {3, 3, 3, 3, 3, 3, 3};
        state.marks[1] = {3, 3, 3, 3, 3, 3, 3};
        state.score[0] = 10;
        state.score[1] = 20;
        const auto result = apply_hit(state, 20, 1);
        expect(result == HitResult::closed, "no se anota si ambos cerraron");
        expect(!state.finished, "no se gana con menos puntos");
    }

    {
        State state;
        const auto result = apply_hit(state, 25, 3);
        expect(result == HitResult::invalid, "el bull no admite triple");
    }
}

} // namespace

int main() {
    test_eight_ball();
    test_darts();
    test_cricket();

    if (failures != 0) {
        std::cerr << failures << " test(s) fallaron\n";
        return 1;
    }

    std::cout << "eightbull core " << eightbull::version() << ": tests OK\n";
    return 0;
}

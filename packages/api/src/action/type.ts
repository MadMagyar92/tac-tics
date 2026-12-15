/**
 * Contains the action name, game state, and all other object parameters to
 * formulate an {@link ActionPlan}.
 */
export type ActionInput = {
  name: string;
};

/**
 * Contains the game objects to transform and any other action properties.
 * The action plan has all the  necessary information to generate an
 * {@link ActionResult} without any additional object loads.
 */
export type ActionPlan = {
  name: string;
};

/**
 * Contains the transformed objects of an {@link ActionPlan}, which can then be
 * committed.
 */
export type ActionResult = {
    name: string;
};

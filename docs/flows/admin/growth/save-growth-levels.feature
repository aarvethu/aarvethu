@flow:ADM-GROWTH-LEVELS @role:admin @ui-verified
Feature: Save growth level definitions
  As a Super Admin I want to define the growth levels so that colleges can climb tiers by confirmed admissions.

  Background:
    Given I am signed in as a Super Admin and I open the "Growth" tab of the Admin console

  Scenario: Admin sees the growth levels
    Then I see "Growth levels" with the note "2–6 admissions-gated tiers. Reaching a threshold auto-grants its credits."
    And I see each level card with its name, key, admissions threshold, credits and path to the skip price

  Scenario: Admin adds and orders a level
    When I choose "Add level"
    Then a new blank level is added
    And I can set its "Name", "Key", "Min admissions", "Credits grant" and "Skip price (₹)"
    And I can move it with "Move up" or "Move down", or remove it

  Scenario: Admin adds a benefit
    When I type a benefit in the benefits box
    Then I see "Add a benefit and press Enter"
    And the benefit appears as a chip
    And I can remove a benefit

  Scenario: No benefits yet
    Given a level has no benefits
    Then I see "No benefits configured yet."

  Scenario: Admin saves the levels
    When I choose "Save growth engine"
    Then the button shows "Saving…" while saving
    And I see "Growth engine saved."
    And the new levels are used for colleges from then on

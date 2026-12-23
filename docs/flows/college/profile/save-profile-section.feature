@flow:COLL-PROFILE-EDIT @role:college @ui-verified
Feature: Edit and save a profile section
  As a college partner I want to edit my profile cards and save once per card so that my listing stays accurate.

  Background:
    Given I am signed in as a college partner and I open the "Profile" tab of the college console

  Scenario: College edits a card and saves it
    When I choose "Edit" on the card for my basic or legal details
    Then the card shows "Editing" and its inputs
    When I change a value and choose "Save changes"
    Then the card saves my changes and returns to its read view

  Scenario: College edits fields across several cards
    When I change a value in one card and a value in another card
    And I choose "Save changes"
    Then everything typed in each card is saved

  Scenario: A required field is left empty
    When I clear a required field such as the institution name
    And I choose "Save changes"
    Then the card stays in editing, "Required" is shown beside the empty field, and "Save changes" stays disabled

  Scenario: Card without inputs
    For "Hero & gallery" or "Courses" I see "Close" instead of "Save changes"
    And in that card I can use the gallery and course controls directly

  Scenario: Support-role user tries to edit bank details
    Given I am signed in with the support role for this college
    Then the bank card shows "Admin role only"
    And I cannot edit the bank details

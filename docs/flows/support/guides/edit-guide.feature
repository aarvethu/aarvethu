@flow:SUP-GUIDE-EDIT @role:support @ui-verified
Feature: Edit a guide
  As a support user I want to edit a guide’s details so that their listing stays correct.

  Background:
    Given I am signed in as a support user and I open the "Guides" tab of the support console

  Scenario: Support user edits a guide
    When I choose the edit control on a guide
    And I change details such as the name, headline, specialties, regions, experience or guidance fee
    And I save
    Then the guide shows the updated details

  Scenario: Saving fails
    Given the changes cannot be saved
    Then I see the reason in a message
    And the guide keeps the old details

  Scenario: Tourist who is not support staff
    Given I am signed out
    When I open the "Guides" tab
    Then I am asked to sign in as a support user

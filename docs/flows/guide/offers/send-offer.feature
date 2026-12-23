@flow:GUIDE-OFFERS-CREATE @role:guide @ui-verified
Feature: Send an offer to a student
  As a guide I want to submit a fee concession for a college so that the college can approve it for students.

  Background:
    Given I am signed in as a guide and I open the "Offers" tab of the guide console

  Scenario: Guide submits a new fee concession
    When I fill the "New fee concession" form by choosing a college and a course
    And I enter the original fee and the concession fee
    And I add a note about the intake
    And I choose "Submit for college approval"
    Then I see "Sending…" and then "Offer sent to the college for approval."
    And the offer appears under "My offers" with "Pending college approval"

  Scenario: Guide leaves required details empty
    When I choose "Submit for college approval" without a college, course or fee
    Then the offer is not sent
    And I see what is missing

  Scenario: Sending fails
    Given the offer cannot be sent
    Then I see the reason in a message
    And my form values stay filled

  Scenario: Visitor who is not a guide
    Given I am signed out
    When I open the "Offers" tab
    Then I am asked to sign in as a guide

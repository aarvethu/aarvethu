@flow:PUB-HOME-FOUNDING-CTA @role:public @ui-verified
Feature: Open the Founding 100+ page
  As a college representative I want to open the Founding 100+ campaign from the landing page so that I can register my institution.

  Background:
    Given I am signed out and I open the landing page

  Scenario: Visitor opens the Founding 100+ page
    When I see the "Founding 100+ Partners" banner
    Then I read "Join as a college partner and establish your place on the platform from day one."
    When I choose "Partner With Us"
    Then the Founding 100+ page opens

  Scenario: Visitor uses the same banner while signed in
    Given I am signed in as a college partner
    When I open the landing page and choose "Partner With Us"
    Then the Founding 100+ page still opens
